<?php

function juph_open_download_registry(string $path, bool $write)
{
    if ($write && !file_exists($path) && !is_link($path)) {
        $previous_umask = umask(0077);
        try {
            $file = @fopen($path, 'x+be');
        } finally {
            umask($previous_umask);
        }
    }

    clearstatcache(true, $path);
    $entry = @lstat($path);
    if ($entry === false && !$write) {
        return null;
    }
    if ($entry === false || ($entry['mode'] & 0170000) !== 0100000 || $entry['nlink'] !== 1) {
        throw new RuntimeException('The download registry must be a regular file with one link: ' . $path);
    }

    $php_uid = function_exists('posix_geteuid') ? posix_geteuid() : null;
    if ($php_uid !== null && $entry['uid'] !== $php_uid) {
        throw new RuntimeException(sprintf(
            'Download registry %s is owned by UID %d. Set its owner to the PHP worker UID %d.',
            $path, $entry['uid'], $php_uid
        ));
    }
    if (($entry['mode'] & 0777) !== 0600) {
        // Repair an existing registry created with permissions such as 0644.
        if ($php_uid === null || !@chmod($path, 0600)) {
            throw new RuntimeException('Set permissions on the download registry to 0600: ' . $path);
        }
    }

    $file = ($file ?? false) ?: @fopen($path, $write ? 'r+be' : 'rbe');
    if ($file === false || !flock($file, $write ? LOCK_EX : LOCK_SH)) {
        throw new RuntimeException('Could not open and lock the download registry.');
    }
    $opened = fstat($file);
    if ($opened === false || $opened['dev'] !== $entry['dev'] || $opened['ino'] !== $entry['ino']) {
        fclose($file);
        throw new RuntimeException('The download registry changed while opening it.');
    }
    if (($opened['mode'] & 0777) !== 0600) {
        fclose($file);
        throw new RuntimeException('Set permissions on the download registry to 0600: ' . $path);
    }
    return $file;
}

function juph_list_yt_dlp_downloads(string $registry_path = JUPH_DOWNLOAD_REGISTRY): array
{
    $registry = juph_open_download_registry($registry_path, false);
    if ($registry === null) {
        return [];
    }

    $rows = [];
    $owner = fstat($registry)['uid'];
    try {
        while (($row = fgetcsv($registry, 0, ',', '"', '')) !== false) {
            if (isset($row[1]) && is_string($row[0]) && ctype_digit($row[0]) && (int) $row[0] > 0) {
                if (count($row) === 4 && ctype_digit($row[1])) {
                    $rows[] = [(int) $row[0], $row[2], $row[3], (int) $row[1]];
                } else {
                    // Older rows stored the log path immediately after the PID.
                    $rows[] = [(int) $row[0], $row[1], $row[2] ?? '', (int) ($row[3] ?? 0)];
                }
            }
        }
    } finally {
        fclose($registry);
    }

    $running = [];
    $finished = [];
    $log_prefix = rtrim(sys_get_temp_dir(), DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'juph-yt-dlp-';
    foreach (array_reverse($rows) as [$pid, $path, $url, $started_at]) {
        if (strpos($path, $log_prefix) !== 0 || dirname($path) !== dirname($log_prefix)) {
            continue;
        }
        clearstatcache(true, $path);
        $info = @lstat($path);
        if ($info === false || ($info['mode'] & 0170077) !== 0100000 || $info['uid'] !== $owner) {
            continue;
        }
        $args = explode("\0", (string) @file_get_contents('/proc/' . $pid . '/cmdline'));
        $active = in_array($path, $args, true);
        if (!$active && (count($finished) >= 10 || $info['mtime'] < time() - 3600)) {
            continue;
        }

        $log = (string) @file_get_contents($path, false, null, max(0, $info['size'] - 8192), 8192);
        $analysis = juph_analyze_download_log($path, $active);

        $entry = [
            'id' => hash('sha256', $path),
            'started_at' => $started_at > 0 ? $started_at : null,
            'name' => $analysis['name'] !== '' ? $analysis['name'] : (parse_url($url, PHP_URL_HOST) ?: ''),
            'url' => $url,
            'log' => $log,
            'status' => $analysis['status'],
            'summary' => $analysis['summary'],
        ];
        if ($entry['status'] === 'running') {
            $running[] = $entry;
        } else {
            $finished[] = $entry;
        }
    }
    return array_merge($running, $finished);
}

function juph_analyze_download_log(string $path, bool $active): array
{
    $name = $activity = $error = $completed = $audio = $audio_progress = $item_progress = $item = '';
    $exit = null;
    $file = @fopen($path, 'rb');
    if ($file !== false) {
        while (($chunk = fgets($file, 8192)) !== false) {
            foreach (explode("\r", trim($chunk)) as $line) {
                // yt-dlp may add terminal color codes even in redirected output.
                $line = preg_replace('/\x1b\[[0-9;]*m/', '', $line);
                if (preg_match('/^yt-dlp exit status: (\d+)$/', $line, $match)) {
                    $exit = (int) $match[1];
                } elseif (preg_match('/^ERROR:\s*(.+)$/', $line, $match)) {
                    $error = $match[1];
                    $activity = 'Latest error: ' . $error;
                } elseif (preg_match('/^\[download\] Downloading item (\d+) of (\d+)/', $line, $match)) {
                    $item = 'Item ' . $match[1] . ' of ' . $match[2] . ' · ';
                    $item_progress = '';
                    $activity = 'Preparing download';
                } elseif (preg_match('/^\[download\] Destination:\s+(.+)$/', $line, $match)) {
                    $filename = basename($match[1]);
                    $title = pathinfo($filename, PATHINFO_FILENAME);
                    $name = trim(str_replace('_', ' ', preg_replace('/-?\[[A-Za-z0-9_-]{11}\]$/', '', $title)));
                    $activity = 'Starting download';
                } elseif (preg_match('/^\[ExtractAudio\] Destination:\s+(.+)$/', $line, $match)) {
                    $audio = basename($match[1]);
                    $audio_progress = $item_progress;
                    $activity = 'Extracting audio · ' . $audio;
                } elseif (preg_match('/^\[download\]\s+(\d+(?:\.\d+)?%)(.*)$/', $line, $match)) {
                    $progress = preg_replace('/\s+/', ' ', trim($match[1] . $match[2]));
                    if ((float) $match[1] >= 100) {
                        $completed = $item_progress = $progress;
                        $activity = 'Downloaded · ' . $progress;
                    } else {
                        $activity = 'Downloading · ' . $progress;
                    }
                } elseif (preg_match('/^\[download\]\s+(.+ has already been downloaded)$/', $line, $match)) {
                    $activity = $match[1];
                }
            }
        }
        fclose($file);
    }

    if ($exit === 0) {
        $status = 'finished';
        $summary = $error === '' ? 'Finished' : 'Finished with errors';
        if ($audio !== '') {
            $summary .= ($error === '' ? ' · Audio saved as ' : ' · Audio destination: ') . $audio;
            $completed = $audio_progress;
        }
        if ($completed !== '') {
            $summary .= ' · ' . $completed;
        }
        if ($error !== '') {
            $summary .= ' · Latest error: ' . $error;
        } elseif ($audio === '' && $completed === '' && $activity !== '') {
            $summary .= ' · ' . $activity;
        }
    } elseif ($exit !== null) {
        $status = 'failed';
        $summary = 'Failed (exit ' . $exit . ')' . ($error !== '' ? ' · ' . $error : '');
    } elseif ($active) {
        $status = 'running';
        $summary = $item . ($activity !== '' ? $activity : 'Preparing download');
    } else {
        $status = 'stopped';
        $summary = 'Stopped before completion' . ($error !== '' ? ' · ' . $error : '');
    }
    return ['name' => $name, 'status' => $status, 'summary' => $summary];
}

/**
 * Start a background download and return its PID and log path.
 * Pass the path to a virtual environment's Python to use its yt-dlp installation.
 */
function juph_start_yt_dlp_download(
    string $url,
    string $download_directory,
    string $python_pip = 'pipx',
    string $registry_path = JUPH_DOWNLOAD_REGISTRY
): array
{
    $url = trim($url);
    if (!filter_var($url, FILTER_VALIDATE_URL)
        || !in_array(strtolower(parse_url($url, PHP_URL_SCHEME)), ['http', 'https'], true)) {
        throw new InvalidArgumentException('Enter a valid HTTP or HTTPS URL.');
    }

    $directory = realpath($download_directory);
    if ($directory === false || !is_dir($directory)) {
        throw new InvalidArgumentException('PHP could not resolve the download directory (' . $download_directory . '). Check the directory, symlink target, and parent directory permissions.');
    }
    if (!is_writable($directory)) {
        throw new InvalidArgumentException('PHP can resolve the download directory (' . $download_directory . ') but cannot write to it. Check write permissions on the target for the web server account.');
    }

    $playlist_filename = '';
    if (stripos($url, 'list') !== false) {
        parse_str((string) parse_url($url, PHP_URL_QUERY), $query);
        $playlist_id = $query['list'] ?? '';
        $playlist_filename = is_string($playlist_id) && preg_match('/\A[A-Za-z0-9_-]{1,160}\z/', $playlist_id)
            ? 'playlist_' . $playlist_id . '.txt'
            : 'playlist_' . bin2hex(random_bytes(8)) . '.txt';
    }

    $log = tempnam(sys_get_temp_dir(), 'juph-yt-dlp-');
    if ($log === false) {
        throw new RuntimeException('Could not create the download log.');
    }

    $worker = <<<'SH'
cd "$1" || exit 1
python_pip=$2
url=$3
yt_dlp_options="--min-sleep-interval 6 --max-sleep-interval 34 --sub-format srt --sub-lang en,de --limit-rate 25M --restrict-filenames -f bestaudio --extract-audio --audio-format mp3 --audio-quality 1 --embed-thumbnail --add-metadata --ignore-errors --newline --progress-delta 5"
playlist=$4

if ! which ffmpeg; then
    printf '%s\n' 'ffmpeg is not available, you probably want to install it with like "sudo apt install ffmpeg".' >&2
fi;

if ! which yt-dlp; then
    if ! $python_pip install --global yt-dlp; then
        printf '%s\n' 'Installing yt-dlp failed.' >&2
    fi;
fi;

if ! "$python_pip" upgrade --global yt-dlp; then
    printf '%s\n' 'yt-dlp upgrade failed. Trying the installed version.' >&2
fi

if [ -n "$playlist" ]; then
    if temporary_playlist=$(mktemp .juph-playlist.XXXXXXXX); then
        if yt-dlp --flat-playlist --skip-download --verbose --ignore-errors \
            --print 'Video-ID: %(id)s    https://youtube.com/watch?v=%(id)s    %(title)s' \
            -- "$url" > "$temporary_playlist" && [ -s "$temporary_playlist" ]; then
            mv -fT -- "$temporary_playlist" "$playlist"
        else
            printf '%s\n' 'No playlist entries were exported.' >&2
        fi
        if [ -f "$temporary_playlist" ]; then
            rm -f -- "$temporary_playlist"
        fi
    fi
fi

starttime=$(date +%s)
yt-dlp $yt_dlp_options -- "$url"
status=$?
endtime=$(date +%s)
printf 'yt-dlp exit status: %s\n' "$status"
printf 'yt-dlp running duration: %s\n' "$(($endtime - $starttime))"
exit "$status"
SH;

    // Include the unique log path in the worker arguments to distinguish reused PIDs.
    $arguments = [$worker, 'juph-yt-dlp', $directory, $python_pip, $url, $playlist_filename, $log];
    $command = 'command -v nohup >/dev/null 2>&1 || exit 127; nohup /bin/sh -c '
        . implode(' ', array_map('escapeshellarg', $arguments))
        . ' </dev/null >>' . escapeshellarg($log) . ' 2>&1 & echo $!';

    $registry = juph_open_download_registry($registry_path, true);
    try {
        if (fseek($registry, 0, SEEK_END) !== 0) {
            throw new RuntimeException('Could not seek to the end of the download registry.');
        }
        $output = [];
        $status = 0;
        $started_at = time();
        exec($command, $output, $status);
        $pid = (int) ($output[0] ?? 0);
        if ($status !== 0 || $pid <= 0) {
            throw new RuntimeException('Could not launch the download. See ' . $log);
        }
        if (fputcsv($registry, [$pid, $started_at, $log, $url], ',', '"', '') === false || !fflush($registry)) {
            throw new RuntimeException('Download launched but could not be recorded. See ' . $log);
        }
    } finally {
        fclose($registry);
    }

    return ['pid' => $pid, 'log' => $log];
}
