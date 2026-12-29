/* vim: set syntax=javascript: */
var searchField;
var searchListWrapper;
var audioPlayer;
var audioCaption;
var audioSubcaption;
var playlistWrapper;
var sessionPlaylist;
var playlistEle;
var playlistObj;
var BODY;
var contextMenu;
var sessionId;
var userAgent;
var ajax;
var currentTracklist = undefined;
function init()
{
  audioPlayer = document.getElementById("audio_player");
  playlistWrapper = document.getElementById("playlist_wrapper");
  playlistObj = new PlaylistClass();
  playlistObj.assumePlaylist();
  audioPlayer.addEventListener("wheel", playlistObj.onwheel);
  audioPlayer.addEventListener("play", playlistObj.onplay);
  audioPlayer.addEventListener("ended", playlistObj.trackEnded);
  audioPlayer.addEventListener("error", playlistObj.onerror);
  audioCaption = document.getElementById("audio_caption");
  audioSubcaption = document.getElementById("audio_subcaption");
  BODY = document.getElementsByTagName("body")[0];
  sessionId = window.juph.sessionId;
  userAgent = window.juph.userAgent;
  juffImg.init();
  MultiPane.init();
  MultiPane.registerPopulator("Search", SearchPane);
  MultiPane.registerPopulator("Configuration", ConfigurationPane);
  MultiPane.registerPopulator("Menu", MenuPane);
  MultiPane.registerPopulator("Radio", RadioPane);
  MultiPane.registerPopulator("DL", DownloadPane);
  MultiPane.registerPopulator("History", HistoryPane);

  //initialize Playlist with previous session's playlist
  playlistObj.fetchSessionPlaylist();
}
var MultiPane = {
  wrapper: undefined,
  optionsWrapper: undefined,
  panes: new Map(),
  selectedPane: undefined,
  init: function() {
    MultiPane.wrapper = document.querySelector(".multi_pane_wrapper");
    MultiPane.optionsWrapper = document.querySelector(".options_wrapper");
  },
  clear: function() {
    const selected = MultiPane.selectedPane;
    if(selected)
    {
      selected.optionElement.classList.remove("options_element_selected");
      if(selected.pane.fini)
      {
        selected.pane.fini();
      }
      MultiPane.selectedPane = undefined;
    }
    removeChilds(MultiPane.wrapper);
  },
  registerPopulator(name, Pane) {
    if(MultiPane.panes.has(name)) return;
    const pane = new Pane();
    const optionElement = advancedCreateElement("div", MultiPane.optionsWrapper, "options_element");
    const icon = pane.icon;
    const control = advancedCreateElement("button", optionElement, "options_button", undefined, icon ? undefined : name);
    control.type = "button";
    if(icon)
    {
      const image = advancedCreateElement("img", control, icon.className);
      image.width = icon.width;
      image.height = icon.height;
      image.src = icon.src;
      image.alt = "";
      if(icon.idName) image.id = icon.idName;
      control.setAttribute("aria-label", icon.title || name);
      if(icon.title) control.title = icon.title;
    } else
    {
      control.title = pane.title;
    }
    control.addEventListener("click", () => MultiPane.select(name));
    MultiPane.panes.set(name, {pane, optionElement});

    if(MultiPane.panes.size === 1)
    {
      setTimeout(() => MultiPane.select(name), 5);
    }
  },
  select: function(selectedName) {
    const selected = MultiPane.panes.get(selectedName);
    MultiPane.clear();
    if(!selected) return;

    MultiPane.selectedPane = selected;
    selected.optionElement.classList.add("options_element_selected");
    advancedCreateElement("div", MultiPane.wrapper, "multi_pane_heading", undefined, selectedName);
    selected.pane.init(MultiPane.wrapper);
  }
};
function setSearchVisibility(setVisible)
{
  var rightWrapper = document.querySelector(".right_wrapper");
  for(var i = 0; i < rightWrapper.childNodes.length; ++i)
  {
    if(rightWrapper.childNodes[i].style)
    {
      if(setVisible)
      {
        rightWrapper.childNodes[i].style.display = "block";
      } else {
        rightWrapper.childNodes[i].style.display = "none";
      }
    }
  }
}
function ConfigurationPane()
{
  this.icon = {
    src: "img/gear.png",
    width: 50,
    height: 50,
    idName: "img_gear",
    className: undefined,
    title: "Configuration Pane"
  };
  this.init = function(parentEle) {
    myPane = advancedCreateElement("div", parentEle, "configuration_wrapper");
    var logOutButton = advancedCreateElement("button", myPane, "configuration_button", undefined, "Log Out");
    logOutButton.addEventListener("click", doLogOut);
    var rescanButton = advancedCreateElement("button", myPane, "configuration_button", undefined, "Rescan all files");
    rescanButton.addEventListener("click", function(parentEle) { return function () { if(confirm("Are you sure you want to rescan all files?")) { configurationRescanAllFiles(parentEle); } } }(parentEle));
    var sessionIdEle = advancedCreateElement("div", myPane, "configuration_session_id", undefined, "Session-Id: " + sessionId);
  };
}
function SearchPane()
{
  this.icon = {
    src: "img/looking-glass-big.png",
    width: 48,
    height: 51,
    idName: "img_search",
    className: undefined,
    title: "Search Pane"
  };
  this.inputEle = undefined;
  this.keyboardEle = undefined;
  this.letterEles = new Array();
  this.lettersLowercase = false;
  this.init = function(parentEle) {
    this.inputEle = advancedCreateElement("input", parentEle, "search_input", undefined, undefined);
    this.inputEle.setAttribute("id", "search_input");
    this.inputEle.setAttribute("size", "20");
    // Restrict showing the virtual keyboard
    if(-1 < userAgent.indexOf("(X11; Linux armv7l)"))
    {
      this.inputEle.addEventListener("click", function(inputEle, selfReference) { return function() { selfReference.inputKeyboard(inputEle); } }(this.inputEle, this));
    }
    var listWrapper = advancedCreateElement("div", parentEle, "search_list_wrapper", undefined, undefined);
    listWrapper.setAttribute("id", "search_list_wrapper");
    //set globals
    searchField = this.inputEle;
    searchField.addEventListener("keyup", search_keyup);
    searchListWrapper = listWrapper;
    if(currentTracklist)
    {
      currentTracklist.assumeSearchList();
    } else {
      fetchPopular();
    }
    this.inputEle.focus({preventScroll: true});
  };
  this.inputKeyboard = function(inputEle)
  {
    if(this.keyboardEle)
    {
      return;
    }
    var keys = [ ['1', '2', '3', '4', '5', '6', '7', '8',
                  '9', '0'], ['Q', 'W', 'E', 'R', 'T', 'Y',
                  'U', 'I', 'O', 'P'], ['A', 'S', 'D', 'F',
                  'G', 'H', 'J', 'K', 'L', ':'], ['Z', 'X',
                  'C', 'V', 'B', 'N', 'M', '.', '-', '_']];
    var keyboardMain = document.createElement("div");
    keyboardMain.setAttribute("class", "keyboard_main_wrapper");
    var keyboardLetters = advancedCreateElement("div", keyboardMain, "keyboard_letter_wrapper");
    for(var i = 0; i < keys.length; ++i)
    {
      for(var j = 0; j < keys[i].length; ++j)
      {
        var curLetter = advancedCreateElement("div", keyboardLetters, "keyboard_key_letter", undefined, keys[i][j]);
        curLetter.addEventListener("click", function(selfReference, keyboardMain, key) { return function() { selfReference.keyClicked(keyboardMain, key); }; }(this, keyboardMain, keys[i][j]));;
        this.letterEles.push(curLetter);
      }
    }
    advancedCreateElement("div", keyboardLetters, "keyboard_key_shift", undefined, "⇫").addEventListener("click", function(selfReference, keyboardMain, key) { return function() { selfReference.keyClicked(keyboardMain, key); }; }(this, keyboardMain, "shift"));
    advancedCreateElement("div", keyboardLetters, "keyboard_key_space", undefined, " ").addEventListener("click", function(selfReference, keyboardMain, key) { return function() { selfReference.keyClicked(keyboardMain, key); }; }(this, keyboardMain, " "));
    advancedCreateElement("div", keyboardMain, "keyboard_key_backspace", undefined, "←").addEventListener("click", function(selfReference, keyboardMain, key) { return function() { selfReference.keyClicked(keyboardMain, key); }; }(this, keyboardMain, "backspace"));
    advancedCreateElement("div", keyboardMain, "keyboard_key_enter", undefined, "↵").addEventListener("click", function(selfReference, keyboardMain, key) { return function() { selfReference.keyClicked(keyboardMain, key); }; }(this, keyboardMain, "\n"));
    this.keyboardEle = BODY.appendChild(keyboardMain);
  };
  this.keyClicked = function(keyboardEle, key)
  {
    if("shift" == key) {
      //TODO: program me somehow
      this.lettersLowercase = !this.lettersLowercase;
      for(var i = 0; i < this.letterEles.length; ++i)
      {
        if(this.lettersLowercase)
        {
          this.letterEles[i].firstChild.nodeValue = this.letterEles[i].firstChild.nodeValue.toLowerCase();
        } else {
          this.letterEles[i].firstChild.nodeValue = this.letterEles[i].firstChild.nodeValue.toUpperCase();
        }
      }
    } else if("backspace" == key)
    {
      var str = this.inputEle.value;
      if(0 < str.length)
      {
        str = str.substring(0, str.length - 1);
        this.inputEle.value = str;
      }
    } else if("\n" == key)
    {
      this.keyboardEle.parentNode.removeChild(this.keyboardEle);
      this.keyboardEle = undefined;
      this.letterEles = new Array();
      this.lettersLowercase = false;
      fetch_tracks("matching_tracks", this.inputEle.value, 0);
    } else
    {
      if(this.lettersLowercase)
      {
        this.inputEle.value += key.toLowerCase();
      } else
      {
        this.inputEle.value += key.toUpperCase();
      }
      if(2 < this.inputEle.value.length)
      {
        fetch_tracks("matching_tracks", this.inputEle.value, 0);
      }
    }
  }
}
function RadioPane()
{
  this.icon = {
    src: "img/radio-inactive.png",
    width: 50,
    height: 50,
    idName: "img_radio",
    className: undefined,
    title: "Radio Pane"
  };
  this.init = function(parentEle) {
    var radioWrapper = advancedCreateElement("div", parentEle, "radio_pane_wrapper");
    advancedCreateElement("p", radioWrapper, undefined, undefined, "The programmer has been too lazy to program this feature yet.");
    advancedCreateElement("div", radioWrapper, "radio_play_button", undefined, "Play Klassik Radio").addEventListener("click", function() {
        audioPlayer.pause();
        audioPlayer.setAttribute("src", "https://klassikr.streamabc.net/klassikradio-simulcast-mp3-mq?sABC=5oq1r14o%230%234ro365069486n29r5oo7n8ps8456q010%237Qvtvgny");
        audioPlayer.play();
      });
  };
}

function HistoryPane()
{
  this.title = "Recently played tracks";
  const wrapper = document.createElement("div");
  const status = advancedCreateElement("p", wrapper, "search_list_description", undefined, "No tracks played in this tab yet.");
  const list = advancedCreateElement("ol", wrapper, "history_list");
  const limit = 50;
  let lastTrack;

  this.init = function(parentEle) {
    parentEle.appendChild(wrapper);
  };

  // A track can emit "playing" again after a pause, seek or buffering delay.
  audioPlayer.addEventListener("ended", () => { lastTrack = undefined; });
  audioPlayer.addEventListener("emptied", () => { lastTrack = undefined; });
  audioPlayer.addEventListener("playing", () => {
    const track = playlistObj.tracks[playlistObj.offset];
    if(!track || track === lastTrack || !audioPlayer.currentSrc) return;
    // The radio pane shares the audio element without changing the playlist.
    if(new URL(audioPlayer.currentSrc).searchParams.get("request_track") !== String(track.id)) return;

    lastTrack = track;
    const started = new Date();
    const entry = document.createElement("li");
    const time = advancedCreateElement("time", entry, undefined, undefined, started.toLocaleTimeString());
    time.dateTime = started.toISOString();
    time.title = started.toLocaleString();
    advancedCreateElement("span", entry, undefined, undefined, track.beautifiedName || basename(track.name));
    list.prepend(entry);
    if(list.childElementCount > limit) list.lastElementChild.remove();
    status.textContent = "Recently played in this tab, newest first";
  });
}

function DownloadPane()
{
  this.title = "Download";
  var form;
  var downloadList;
  var listStatus;
  var lastDownloads;
  var logPanels = new Map();
  var polling;
  var timer;

  async function refreshDownloads(poll)
  {
    try
    {
      var response = await fetch("?ajax&download_status", { signal: poll.signal });
      var result = await response.json();
      if(poll.signal.aborted) return;
      if(!response.ok || !result.success)
      {
        throw new Error(result.failure_reason || "Could not load downloads.");
      }

      listStatus.textContent = result.downloads.length ? "" : "No recent downloads.";
      var snapshot = JSON.stringify(result.downloads);
      if(snapshot !== lastDownloads)
      {
        var nextLogPanels = new Map();
        removeChilds(downloadList);
        result.downloads.forEach(function(download) {
          var entry = advancedCreateElement("section", downloadList, "download_entry");
          advancedCreateElement("h4", entry, undefined, undefined, download.name || "Unknown title");
          var startedAt = download.started_at ? new Date(download.started_at * 1000) : null;
          var timeLabel = startedAt ? startedAt.toLocaleString() : "Start time unavailable";
          var details = advancedCreateElement("p", entry, "download_details");
          if(startedAt)
          {
            var time = advancedCreateElement("time", details, undefined, undefined, timeLabel);
            time.dateTime = startedAt.toISOString();
          } else
          {
            details.appendChild(document.createTextNode(timeLabel));
          }
          details.appendChild(document.createTextNode(" · " + download.status));
          if(/^https?:\/\//i.test(download.url))
          {
            var link = advancedCreateElement("a", entry, "download_url", undefined, download.url);
            link.href = download.url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
          }
          advancedCreateElement("p", entry, "download_summary", undefined, download.summary || download.status);

          var panel = logPanels.get(download.id);
          if(panel)
          {
            entry.appendChild(panel);
          } else
          {
            panel = advancedCreateElement("details", entry, "download_log_details");
            advancedCreateElement("summary", panel, undefined, undefined, "Recent log output");
            advancedCreateElement("pre", panel, "download_log");
          }
          var log = panel.lastElementChild;
          var logText = download.log || "Waiting for log output…";
          if(log.textContent !== logText)
          {
            var scrollTop = log.scrollTop;
            log.textContent = logText;
            log.scrollTop = scrollTop;
          }
          nextLogPanels.set(download.id, panel);
        });
        logPanels = nextLogPanels;
        lastDownloads = snapshot;
      }
    } catch(error)
    {
      if(!poll.signal.aborted)
      {
        listStatus.textContent = error.message || "Could not load downloads.";
      }
    } finally
    {
      if(!poll.signal.aborted)
      {
        timer = setTimeout(function() { refreshDownloads(poll); }, 5000);
      }
    }
  }

  this.fini = function() {
    polling.abort();
    clearTimeout(timer);
  };

  this.init = function(parentEle) {
    polling = new AbortController();
    if(form)
    {
      parentEle.appendChild(form);
      refreshDownloads(polling);
      return;
    }

    form = advancedCreateElement("form", parentEle, "download_form");
    var label = advancedCreateElement("label", form, undefined, undefined, "Video or playlist URL");
    label.htmlFor = "download_url";
    var url = advancedCreateElement("input", form);
    url.id = "download_url";
    url.type = "url";
    url.required = true;
    var submit = advancedCreateElement("button", form, undefined, undefined, "Start download");
    submit.type = "submit";
    var status = advancedCreateElement("p", form, "download_status");
    status.setAttribute("role", "status");
    advancedCreateElement("h3", form, "download_list_heading", undefined, "Downloads");
    listStatus = advancedCreateElement("p", form, "download_status", undefined, "Loading downloads…");
    listStatus.setAttribute("role", "status");
    downloadList = advancedCreateElement("div", form, "download_list");
    refreshDownloads(polling);

    form.addEventListener("submit", async function(event) {
      event.preventDefault();
      if(submit.disabled) return;

      submit.disabled = true;
      status.textContent = "Starting download…";
      try
      {
        var response = await fetch("?ajax&start_download", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: url.value.trim() })
        });
        var result = await response.json();
        if(response.ok && result.success)
        {
          status.textContent = "Download started in the background.";
        } else
        {
          status.textContent = result.failure_reason || "Could not start the download.";
        }
      } catch(error)
      {
        status.textContent = "Could not confirm that the download started.";
      } finally
      {
        submit.disabled = false;
      }
    });
  };
}

function MenuPane()
{
  this.icon = {
    src: "img/menu-inactive.png",
    width: 50,
    height: 50,
    idName: "img_menu",
    className: undefined,
    title: "Menu Pane"
  };
  this.init = function(parentEle) {
    var menuWrapper = advancedCreateElement("div", parentEle, "menu_pane_wrapper");
    var ulEle = advancedCreateElement("ul", menuWrapper, "menu_search_list");
    var searchOptions = [
        ["Popular", "popular", "all"],
        ["Popular Playlists", "popular", "playlist"],
        ["Popular Files", "popular", "file"],
        ["Newest", "newest", "all"],
        ["Newest Playlists", "newest", "playlist"],
        ["Newest Files", "newest", "file"]
      ];
    for(var i = 0; i < searchOptions.length; ++i)
    {
      advancedCreateElement("li", ulEle, "menu_search_link", undefined, searchOptions[i][0]).addEventListener(
          "click",
          function(methodName, methodParam) { return function() {
              MultiPane.select("Search");
              fetch_tracks(methodName, methodParam);
            }; }(searchOptions[i][1], searchOptions[i][2])
        );
    }
  };
}

function configurationRescanAllFiles(parentEle)
{
  if(parentEle)
  {
    for(var arrEles = document.querySelectorAll(".configuration_button"), i = 0; i < arrEles.length; ++i)
    {
      arrEles[i].disabled = true;
    }
    advancedCreateElement("br", parentEle);
    var processEle = advancedCreateElement("div", parentEle, "configuration_processing", undefined, ".");
    var req = new XMLHttpRequest();
    req.open("GET", "?ajax&scan_music_dir");
    req.addEventListener("load", function(processEle) {
      return function(evt) {
        //processEle.parentNode.removeChild(processEle);
        var jsonText = evt.target.responseText;
        var jsonObj;
        try {
          jsonObj = JSON.parse(jsonText);
        } catch(exc)
        {
        }
        if(jsonObj && jsonObj.success)
        {
          processEle.firstChild.nodeValue="Successfully rescanned Music Dir";
        } else
        {
          processEle.firstChild.nodeValue="Error occured when trying to rescan";
          console.log(jsonText);
        }
        for(var arrEles = document.querySelectorAll(".configuration_button"), i = 0; i < arrEles.length; ++i)
        {
          arrEles[i].disabled = false;
        }
     }; }(processEle));
    req.send();
    ajax = req;

    setTimeout(updateProcessEle, 200);
    
  }
}
function updateProcessEle()
{
  if(4 > ajax.readyState)
  {
    var processEle = document.querySelector(".configuration_processing");
    if(processEle)
    {
      processEle.firstChild.nodeValue += ".";
      setTimeout(updateProcessEle, 200);
    }
  }
}
function doLogOut()
{
  var splitCookies = document.cookie.split(";");
  for(var i = 0; i < splitCookies.length; ++i)
  {
    var cookieName = splitCookies[i].match(/ *([^=]*)/)[1];
    if(-1 < cookieName.indexOf("access_pwd"))
    {
      document.cookie = cookieName + "=;expires=" + (new Date(0)).toGMTString();
    }
  }
  location.reload();
}
var juffImg = {
  imgArr: [
    {
      src: "img/logo.png",
      width: 178,
      height: 200
    },
    {
      src: "img/country.png",
      width: 140,
      height:165 
    },
    {
      src: "img/rock.png",
      width: 151,
      height: 200
    },
    {
      src: "img/hiphop.png",
      width: 168,
      height: 200
    },
   ],
  ele: undefined,
  init: function()
  {
    juffImg.ele = document.getElementById("juff_img");
    juffImg.setImg(0);
  },
  setImg: function(imgName)
  {
    var match = juffImg.imgArr[0];
    if("string" == (typeof imgName))
    {
      for(var i = 0; i < juffImg.imgArr.length; ++i)
      {
        if(juffImg.imgArr[i].match(imgName))
        {
          match = juffImg.imgArr[i];
          break;
        }
      }
    } else if("number" == (typeof imgName))
    {
      if(-1 < imgName && juffImg.imgArr.length > imgName)
      {
        match = juffImg.imgArr[imgName];
      }
    }
    juffImg.ele.setAttribute("src",    match.src);
    juffImg.ele.setAttribute("width",  match.width);
    juffImg.ele.setAttribute("height", match.height);
  },
  setBase64Img: function(data, mimetype, width, height)
  {
    if(height > 200)
    {
      var scalingFactor = height / 200;
      height /= scalingFactor;
      width /= scalingFactor;
    }
    if(width > 400)
    {
      var scalingFactor = width / 400;
      height /= scalingFactor;
      width /= scalingFactor;
    }
    juffImg.ele.setAttribute("src", "data:" + mimetype + ";base64," + data);
    juffImg.ele.setAttribute("width", width);
    juffImg.ele.setAttribute("height", height);
  },
  getImgCount: function()
  {
    return juffImg.imgArr.length;
  }
};
function PlaylistClass()
{
  this.boundHtml;
  this.titleHtml;
  this.listHtml;
  this.optionsHtml;
  this.htmlTrackCount = 0;
  this.tracks = new Array();
  this.offset = 0;
  this.previousId = -1;
  this.loop = "none";
  this.myName = "";
  this.playRandom = false;
  this.randomArr = new Array();
  this.randomOffset = 0;
  this.playlistName = undefined;
  this.lastChangeTime = 0;
  this.savingTimeout = false;
  this.assumePlaylist = function()
  {
    if(playlistEle)
    {
      playlistEle.parentNode.removeChild(playlistEle);
    }
    var myEle = document.createElement("div");
    myEle.setAttribute("class", "playlist");
    playlistWrapper.appendChild(myEle);
    this.htmlTrackCount = 0;
    this.boundHtml = myEle;
    playlistEle = myEle;
    this.titleHtml = document.createElement("div");
    this.titleHtml.setAttribute("class", "playlist_title");
    this.titleHtml = this.boundHtml.appendChild(this.titleHtml);
    this.listHtml = document.createElement("div");
    this.listHtml.setAttribute("class", "playlist_list");
    this.listHtml = this.boundHtml.appendChild(this.listHtml);
    this.populateOptions();
  }
  this.populateOptions = function()
  {
    this.optionsHtml = document.createElement("div");
    this.optionsHtml.setAttribute("class", "playlist_option_wrapper");
    //add icons
    var optionEle,imgEle;
    var optionsImgs = new Array("img/loopone.png", "img/loopall.png", "img/random.png", "img/save.png", "img/delete.png");
    var optionsTitles = new Array("Loop currently played Song", "Loop whole list", "Play playlist in a random order", "Save as permanently stored playlist", "Discard all entries");
    for(var i = 0; i < optionsImgs.length; ++i)
    {
      optionEle = document.createElement("button");
      optionEle.type = "button";
      optionEle.setAttribute("aria-label", optionsTitles[i]);
      imgEle = document.createElement("img");
      imgEle.alt = "";
      optionEle.setAttribute("class", "playlist_option_div");
      imgEle.setAttribute("class", "playlist_option_img");
      imgEle.setAttribute("src", optionsImgs[i]);
      optionEle.setAttribute("title", optionsTitles[i]);
      optionEle.appendChild(imgEle);
      this.optionsHtml.appendChild(optionEle);
    }
    this.optionsHtml = this.boundHtml.appendChild(this.optionsHtml);
    this.optionsHtml.childNodes[0].addEventListener("click", function() { playlistObj.loopClicked("one"); } );
    this.optionsHtml.childNodes[1].addEventListener("click", function() { playlistObj.loopClicked("all"); } );
    this.optionsHtml.childNodes[2].addEventListener("click", playlistObj.randomClicked);
    this.optionsHtml.childNodes[3].addEventListener("click", playlistObj.save);
    this.optionsHtml.childNodes[4].addEventListener("click", function () { if(confirm("Do you really want to discard the whole list?")) { playlistObj.clearPlaylist(); } });
  }
  this.fetchSessionPlaylist = function()
  {
    var req = new XMLHttpRequest();
    req.open("GET", "?ajax&request_session_playlist=" + encodeURIComponent(sessionId));
    req.addEventListener("load", function(param) {
      var responseJSON = JSON.parse(param.target.responseText);
      if(responseJSON.success && responseJSON.matches)
      {
        for(var i = 0; i < responseJSON.matches.length; ++i)
        {
          playlistObj.enqueueLast(responseJSON.matches[i].id, responseJSON.matches[i].type, responseJSON.matches[i].name);
        }
      }
    });
    req.send();
  }
  this.doCommitIfNoRecentChange = function(paramLastChangeTime)
  {
    if(playlistObj.lastChangeTime == paramLastChangeTime)
    {
      var idString = "";
      for(var i = 0; i < playlistObj.tracks.length; ++i)
      {
        if(0 < i) idString += ",";
        idString += "" + playlistObj.tracks[i].id;
      }
      var req = new XMLHttpRequest();
      req.open("POST", "?ajax&put_session_playlist=" + sessionId);
      req.addEventListener("load", function(param) {
        try {
          if(JSON.parse(param.target.responseText).success)
          {
            console.log("Saved session playlist");
          } else
          {
            console.log("Could not save session playlist");
          }
        } catch(exc)
        {
          console.log("Error when saving session playlist");
        }
      });
      req.setRequestHeader("Content-type", "application/x-www-form-urlencoded");
      req.send("tracks=" + encodeURIComponent(idString));
    }
  }
  this.changedPlaylist = function()
  {
    var curTime = (new Date()).getTime();
    this.lastChangeTime = (new Date()).getTime();
    if(false != this.savingTimeout)
    {
      clearTimeout(this.savingTimeout);
      this.savingTimeout = false;
    }
    if(false == this.savingTimeout)
    {
      this.savingTimeout = setTimeout(function(paramLastChangeTime) { return function() { playlistObj.doCommitIfNoRecentChange(paramLastChangeTime); }; }(curTime), 2000);
    }
  }
  this.enqueueLast = function(trackId, trackType, trackName)
  {
    if("file" == trackType)
    {
      var newTrack = new TrackClass(trackId, trackType, trackName);
      this.tracks.push(newTrack);
      this.addTrackHtml(newTrack, this.tracks.length - 1);
      if(this.playRandom)
      {
        this.randomArr.splice(this.randomOffset + 1 + Math.floor(Math.random() * (this.randomArr.length - 1 - this.randomOffset)), 0, this.tracks.length - 1);
      }
    } else if("playlist" == trackType)
    {
      this.fetchPlaylist(trackId, trackName, "last");
    }
    this.changedPlaylist();
  }
  this.enqueueNext = function(trackId, trackType, trackName)
  {
    playlistObj.enqueueAt(trackId, trackType, trackName, -1);
  }
  this.enqueueAt = function(trackId, trackType, trackName, posAt)
  {
    if("file" == trackType)
    {
      var newTrack = new TrackClass(trackId, trackType, trackName);
      var newPos = posAt;
      if(-1 == newPos )
      {
        newPos = this.offset + 1;
      }
      if(newPos <= this.offset)
      {
        this.offset += 1;
      }
      if(this.tracks.length > newPos)
      {
        this.tracks.splice(newPos, 0, newTrack);
      } else
      {
        this.tracks.push(newTrack);
      }
      this.addTrackHtml(newTrack, newPos);
      if(this.playRandom)
      {
        for(var i = 0; i < this.randomArr.length; ++i)
        {
          if(this.randomArr[i] >= newPos)
          {
            this.randomArr[i] = this.randomArr[i] + 1;
          }
        }
        if(-1 == posAt)
        {
          this.randomArr.splice(this.randomOffset + 1, 0, newPos);
        } else {
          this.randomArr.splice(this.randomOffset + 1 + Math.floor(Math.random() * (this.randomArr.length - this.randomOffset - 2)), 0, newPos);
        }
      }
    } else if("playlist" == trackType)
    {
      this.fetchPlaylist(trackId, trackName, "next");
    }
    this.changedPlaylist();
  }
  this.addTrackHtml = function(trackObj, position)
  {
    var trackLink = document.createElement("a");
    trackLink.setAttribute("href", "#");
    trackLink.addEventListener("click", (event) => {
      if(event.defaultPrevented) return;
      event.preventDefault();
      this.playOffset(Number(event.currentTarget.getAttribute("playlist_offset")));
    });
    trackLink.setAttribute("class", "playlist_link");
    var trackEle = document.createElement("div");
    if(position == this.offset)
    {
      trackEle.setAttribute("class", "playlist_element playlist_selected_element");
    } else
    {
      trackEle.setAttribute("class", "playlist_element");
    }
    trackEle.appendChild(document.createTextNode(trackObj.beautifiedName));
    trackEle.setAttribute("title", "Jump to: " + trackObj.beautifiedName);
    var infoEle = advancedCreateElement("div", trackEle, "playlist_element_info", "float: right; ", "E");
    infoEle.addEventListener("click", function (clickedTrack) { return function (evtObj) {
      evtObj.preventDefault();
      editFileTagsMenu(clickedTrack);
    }; }(trackObj));
    trackEle = trackLink.appendChild(trackEle);
    if(position == (this.htmlTrackCount + 1))
    {
      trackLink = this.listHtml.appendChild(trackLink);
    } else
    {
      this.listHtml.insertBefore(trackLink, this.listHtml.childNodes[position]);
      for(var i = position + 1; i < this.listHtml.childNodes.length; ++i)
      {
        this.updateListElement(i);
      }
    }
    this.htmlTrackCount++;
    trackLink.setAttribute("playlist_offset", position);
    trackLink.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      const row = event.currentTarget;
      const offset = Number(row.getAttribute("playlist_offset"));
      this.contextMenuFor(event.clientX, event.clientY, row.firstElementChild, offset);
    });
  };
  this.contextMenuFor = function(posX, posY, ele, position)
  {
    new ContextMenuClass(posX, posY, ele, [["Jump To", function(position) {
      return function() { playlistObj.playOffset(position);}; }(position)],
      ["Enqueue Next", function(position) {
      return function() { var swapTrack = playlistObj.tracks[position]; playlistObj.removeTrack(position); playlistObj.enqueueNext(swapTrack.id, swapTrack.type, swapTrack.name); }; }(position)],
      ["Duplicate", function(position) {
      return function() { var duplicateTrack = playlistObj.tracks[position]; playlistObj.enqueueAt(duplicateTrack.id, duplicateTrack.type, duplicateTrack.name, position + 1); }; }(position) ],
      ["Remove", function(position) {
      return function() { playlistObj.removeTrack(position); };}(position)]
    ]);
  };
  this.updateListElement = function(position)
  {
    this.listHtml.childNodes[position].setAttribute("playlist_offset", position);
  };
  this.removeTrack = function(position)
  {
    this.tracks.splice(position, 1);
    this.listHtml.removeChild(this.listHtml.childNodes[position]);
    if(position == playlistObj.offset)
    {
      removeChilds(audioCaption);
      audioPlayer.pause();
      playlistObj.previousId = -1;
      audioPlayer.preload = "none";
      audioPlayer.setAttribute("src", "");
    }
    if(position < playlistObj.offset)
    {
      playlistObj.offset--;
    }
    if(position < this.tracks.length)
    {
      for(var i = position; i < this.tracks.length; ++i)
      {
        this.updateListElement(i);
      }
    }
    if(playlistObj.randomArr && 0 < playlistObj.randomArr.length)
    {
      for(var i = 0; i < playlistObj.randomArr.length; ++i)
      {
        if(playlistObj.randomArr[i] > position)
        {
          playlistObj.randomArr[i]--;
        } else if(playlistObj.randomArr[i] == position)
        {
          playlistObj.randomArr.splice(i, 1);
          if(playlistObj.randomOffset > i)
          {
            playlistObj.randomOffset--;
          }
          i--;
        }
      }
    }
    this.changedPlaylist();
  };
  this.scrollTo = function(offset)
  {
    if(this.listHtml && (this.listHtml.scrollTo || this.listHtml.scroll))
    {
      var cumulativeHeight = 0;
      for(var i = 0; i < offset; ++i)
      {
        //need to get the height of the "div"-element (i.e. firstChild),
        //because chrome refuses to report a height
        //for the surrounding "a"-element
        cumulativeHeight += this.listHtml.childNodes[i].firstChild.offsetHeight;
      }
      if(this.listHtml.scrollTo)
      {
        this.listHtml.scrollTo({
          left: 0,
          top: cumulativeHeight,
          behavior: "smooth"});
      } else
      {
        this.listHtml.scroll(0, cumulativeHeight);
      }
    }
  }
  this.length = function()
  {
    return this.tracks.length;
  }
  this.playOffset = function(newOffset)
  {
    if(this.playRandom)
    {
      this.playRandom = false;
      this.setHtmlOption(2, false);
    }
    if(-1 < newOffset && newOffset < playlistObj.tracks.length)
    {
      this.listHtml.childNodes[this.offset].firstChild.setAttribute("class", "playlist_element");
      playlistObj.offset = newOffset;
      this.listHtml.childNodes[this.offset].firstChild.setAttribute("class", "playlist_element playlist_selected_element");
    }
    playlistObj.play();
  }
  this.togglePlayPause = function()
  {
    if(audioPlayer.paused)
    {
      playlistObj.play(true);
    } else
    {
      playlistObj.pause();
    }
  }
  this.pause = function()
  {
    audioPlayer.pause();
  }
  this.play = function(doContinuePlaying)
  {
    try {
      if(this.offset >= this.tracks.length)
      {
        this.offset = 0;
      }
      if(this.offset < this.tracks.length)
      {
        if(this.previousId != this.tracks[this.offset].id)
        {
          var requestUrl = "?ajax&request_track=" + this.tracks[this.offset].id;
          audioPlayer.pause();
          audioPlayer.setAttribute("src", requestUrl);
          audioPlayer.preload = "auto";
          this.loadTrackInformation(this.tracks[this.offset].id);
          juffImg.setImg(Math.floor(1 + Math.random() * (juffImg.getImgCount() - 1)));
        } else
        {
          if(!doContinuePlaying)
          {
            audioPlayer.currentTime = 0;
          }
        }
        audioPlayer.play();
        this.setTitleAudioCaption(this.tracks[this.offset].beautifiedName);
        this.scrollTo(this.offset);
        this.previousId = this.tracks[this.offset].id;
      }
    } catch(exc)
    {
      alert(exc);
    }
  }
  this.setTitleAudioCaption = function(newAudioCaption)
  {
    removeChilds(audioCaption);
    audioCaption.appendChild(document.createTextNode(newAudioCaption));
    document.title = newAudioCaption + " - JUPH";
  }
  this.advance = function(direction)
  {
    if(0 != direction)
    {
      this.listHtml.childNodes[this.offset].firstChild.setAttribute("class", "playlist_element");
      if(this.playRandom)
      {
        this.randomOffset = (this.randomOffset + direction) % this.randomArr.length;
        this.offset = this.randomArr[this.randomOffset];
      } else
      {
        this.offset = (this.offset + direction) % this.tracks.length;
      }
      this.listHtml.childNodes[this.offset].firstChild.setAttribute("class", "playlist_element playlist_selected_element");
    }
  }
  this.playNext = function()
  {
    playlistObj.advance(1);
    playlistObj.play();
  }
  this.onerror = function(evt)
  {
    if(audioPlayer.networkState == HTMLMediaElement.NETWORK_NO_SOURCE)
    {
      playlistObj.trackEnded(evt);
    } else
    {
      console.log("Miscellenaeous error occured with audio Player.");
      console.log(evt);
    }
  }
  this.onwheel = function(evt)
  {
    evt.preventDefault();
    audioPlayer.currentTime = audioPlayer.currentTime + evt.deltaY;
  }
  this.onplay = function(evt)
  {
    playlistObj.play(true);
  }
  this.trackEnded = function(evt)
  {
    if("none" == playlistObj.loop)
    {
      if(playlistObj.playRandom)
      {
        if((playlistObj.randomOffset + 1) < playlistObj.randomArr.length)
        {
          playlistObj.advance(1);
          playlistObj.play();
        }
      } else
      {
        if((playlistObj.offset + 1) < playlistObj.tracks.length)
        {
          playlistObj.advance(1);
          playlistObj.play();
        }
      }
    } else if("all" == playlistObj.loop)
    {
      playlistObj.advance(1);
      playlistObj.play();
    } else if("one" == playlistObj.loop)
    {
      //don't advance offset
      playlistObj.play();
    }
  }
  this.loadTrackInformation = function(trackId)
  {
    var selfReference = this;
    var req = new XMLHttpRequest();
    req.open("GET", "?ajax&file_info=" + trackId);
    req.addEventListener("load", (evtObj) => {
      var response = undefined;
      try
      {
        response = JSON.parse(evtObj.target.responseText)
      } catch(exc)
      {
        console.log("Error parsing file_info JSON.");
      }
      if(response)
      {
        if(response["trackname"] )
        {
          selfReference.setTitleAudioCaption(response.trackname);
        }
        removeChilds(audioSubcaption);
        var relevantTags = ["ALBUM", "ARTIST"]
        for(var i = 0; i < response.tags.length; ++i)
        {
          for(var j = 0; j < relevantTags.length; ++j)
          {
            if(relevantTags[j] == response.tags[i].type)
            {
              advancedCreateElement("div", audioSubcaption, "subcaption_tag", undefined, relevantTags[j] + ":" + response.tags[i].name);
            }
          }
        }
        advancedCreateElement("div", audioSubcaption, "subcaption_tag", undefined, response.stereo);
        if(response.picture)
        {
          juffImg.setBase64Img(response.picture.data, response.picture.mime, response.picture.width, response.picture.height);
        }
      }
    });
    req.send();
  }
  this.setHtmlOption = function(optionNumber, optionEnabled)
  {
    if(optionEnabled)
    {
      playlistObj.optionsHtml.childNodes[optionNumber].setAttribute("class","playlist_option_div playlist_option_div_selected");
    } else
    {
      playlistObj.optionsHtml.childNodes[optionNumber].setAttribute("class","playlist_option_div");
    }
  }
  this.randomClicked = function()
  {
    playlistObj.playRandom = ! playlistObj.playRandom;
    playlistObj.setHtmlOption(2, playlistObj.playRandom);

    if(playlistObj.playRandom)
    {
      var randCopy = new Array();
      var randSelect = new Array();
      for(var i = 0; i < playlistObj.tracks.length; ++i)
      {
        if(i == playlistObj.offset)
        {
          randSelect.push(i);
        } else {
          randCopy.push(i);
        }
      }
      while(randCopy.length > 1)
      {
        var selectedIndex = Math.floor(Math.random() * randCopy.length);
        var popped = randCopy.splice(selectedIndex, 1);
        randSelect.push(popped[0]);
      }
      if(0 < randCopy.length) randSelect.push(randCopy[0]);
      playlistObj.randomArr = randSelect;
      playlistObj.randomOffset = 0;
    }
  }
  this.loopClicked = function(loopStr)
  {
    if(loopStr == playlistObj.loop)
    {
      playlistObj.loop = "none";
    } else {
      playlistObj.loop = loopStr;
    }

    playlistObj.setHtmlOption(0, "one" == playlistObj.loop);
    playlistObj.setHtmlOption(1, "all" == playlistObj.loop);
  }
  this.clearPlaylist = function()
  {
    playlistObj.offset = 0;
    playlistObj.tracks = new Array();
    playlistObj.htmlTrackCount = 0;
    removeChilds(audioCaption);
    removeChilds(playlistObj.listHtml);
    audioPlayer.pause();
    playlistObj.previousId = -1;
    audioPlayer.preload = "none";
    /* this causes firefox to complain
     * "Invalid URI. Load of media resource  failed."
     * however, I don't know how to tell firefox to forget
     * what was stored in an audio element. Although I have
     * tried using the recommended DOM-way by adding <source>
     * elements, that does not work either.
     */
    audioPlayer.setAttribute("src", "");

    playlistObj.setPlaylistName(undefined);
    playlistObj.changedPlaylist();
  }
  this.fetchPlaylist = function(playlistId, playlistName, enqueueWhere)
  {
    var req = new XMLHttpRequest();
    req.open("GET", "?ajax&request_playlist=" + encodeURIComponent(playlistId));
    req.playlistName = playlistName;
    req.addEventListener("load", function(param) {
      var responseJSON = JSON.parse(param.target.responseText);
      if(responseJSON.success && responseJSON.matches)
      {
        if(0 == playlistObj.tracks.length)
        {
          playlistObj.setPlaylistName(param.target.playlistName);
        }
        if("last" == enqueueWhere)
        {
          for(var i = 0; i < responseJSON.matches.length; ++i)
          {
            playlistObj.enqueueLast(responseJSON.matches[i].id, responseJSON.matches[i].type, responseJSON.matches[i].name);
          }
        } else if("next" == enqueueWhere)
        {
          for(var i = responseJSON.matches.length -1; 0 <= i; --i)
          {
            playlistObj.enqueueNext(responseJSON.matches[i].id, responseJSON.matches[i].type, responseJSON.matches[i].name);
          }
        }
      }
    });
    req.send();
  }
  this.save = function()
  {
    var returnVal;
    if(playlistObj.playlistName && 0 < playlistObj.playlistName.length)
    {
      returnVal = prompt("Please enter name of Playlist:", playlistObj.playlistName);
    } else
    {
      returnVal = prompt("Please enter name of Playlist:");
    }
    if(returnVal)
    {
      playlistObj.myName = returnVal;
      var idString = "";
      for(var i = 0; i < playlistObj.tracks.length; ++i)
      {
        if(0 < i) idString += ",";
        idString += "" + playlistObj.tracks[i].id;
      }
      var req = new XMLHttpRequest();
      req.open("POST", "?ajax&put_playlist");
      req.addEventListener("load", function(param) {
        try {
          if(JSON.parse(param.target.responseText).success)
          {
            console.log("Saved playlist");
          } else
          {
            console.log("Could not save playlist");
          }
        } catch(exc)
        {
          console.log("Error when saving playlist");
        }
      });
      req.setRequestHeader("Content-type", "application/x-www-form-urlencoded");
      req.send("playlist_name=" + encodeURIComponent(playlistObj.myName) + "&playlist_tracks=" + encodeURIComponent(idString));
      playlistObj.setPlaylistName(returnVal);
    }
  }
  this.setPlaylistName = function(playlistName)
  {
    playlistObj.playlistName = playlistName;
    removeChilds(playlistObj.titleHtml);
    if(playlistName)
    {
      playlistObj.titleHtml.appendChild(document.createTextNode("Playlist: " + playlistName));
    }
  }
}
function editFileTagsMenu(trackinfo)
{
  var editMenuWrapper = advancedCreateElement("div", BODY, "editmenu_wrapper", undefined, undefined);
  var editMenuTitle = advancedCreateElement("div", editMenuWrapper, "editmenu_title", undefined, basename(trackinfo.name));
  var closeMenuEle = advancedCreateElement("button", editMenuTitle, "editmenu_close", undefined, "X");
  closeMenuEle.type = "button";
  closeMenuEle.setAttribute("aria-label", "Close file editor");
  closeMenuEle.addEventListener("click", function(editMenuReference) { return function () { BODY.removeChild(editMenuReference); }; }(editMenuWrapper));
  var iframeEle = document.createElement("iframe");
  iframeEle.title = "File editor";
  iframeEle.setAttribute("src", "?file_edit_form=" + trackinfo.id);
  iframeEle.setAttribute("class", "editmenu_iframe");
  editMenuWrapper.appendChild(iframeEle);
}
/* TODO: extend this by adding field 'countPlayed' */
function TrackClass(trackId, trackType, trackName, trackCountPlayed, trackTags, length)
{
  this.id = trackId;
  this.type = trackType;
  this.countPlayed = trackCountPlayed;
  this.length = length;
  this.tags = ("" + trackTags).split(",");
  this.name = trackName;
  this.beautifiedName = this.name;
  if("file" == this.type)
  {
    this.beautifiedName = basename(this.beautifiedName);
    this.beautifiedName = beautifySongName(this.beautifiedName);
  } else if("playlist" == this.type)
  {
    this.beautifiedName = "PL: " + this.name;
  }
}
function ContextMenuClass(posX, posY, anchor, optionsArr)
{
  if(contextMenu) contextMenu.selfDestruct();

  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = document.documentElement.clientHeight;
  const overlays = [];
  const addOverlay = (left, top, width, height) => {
    if(width <= 0 || height <= 0) return;
    const overlay = advancedCreateElement("div", BODY, "overlay_veil");
    overlay.style.left = left + "px";
    overlay.style.top = top + "px";
    overlay.style.width = width + "px";
    overlay.style.height = height + "px";
    overlay.addEventListener("click", () => this.selfDestruct());
    overlays.push(overlay);
  };
  if(anchor)
  {
    const rect = anchor.getBoundingClientRect();
    const left = Math.max(0, rect.left);
    const top = Math.max(0, rect.top);
    const right = Math.min(viewportWidth, rect.right);
    const bottom = Math.min(viewportHeight, rect.bottom);
    addOverlay(0, 0, viewportWidth, top);
    addOverlay(0, bottom, viewportWidth, viewportHeight - bottom);
    addOverlay(0, top, left, bottom - top);
    addOverlay(right, top, viewportWidth - right, bottom - top);
  } else
  {
    addOverlay(0, 0, viewportWidth, viewportHeight);
  }

  contextMenu = this;
  this.selfDestruct = function()
  {
    for(const overlay of overlays) overlay.remove();
    this.menuEle.remove();
    contextMenu = undefined;
  };
  this.menuEle = document.createElement("div");
  this.menuEle.className = "contextmenu_wrapper";
  var closeEle = document.createElement("div");
  closeEle.setAttribute("class", "contextmenu_close");
  closeEle.appendChild(document.createTextNode("X"));
  closeEle.addEventListener("click", function() {if(contextMenu && contextMenu.selfDestruct) contextMenu.selfDestruct();});
  this.menuEle.appendChild(closeEle);
  for(var i = 0; i < optionsArr.length; ++i)
  {
    var curEle = document.createElement("div");
    curEle.appendChild(document.createTextNode(optionsArr[i][0]));
    if(optionsArr[i][1])
    {
      curEle.addEventListener("click", function(callback) { return function() {callback(); contextMenu.selfDestruct();} }(optionsArr[i][1]), false);
    }
    curEle.setAttribute("class", "contextmenu_item");
    this.menuEle.appendChild(curEle);
  }
  BODY.appendChild(this.menuEle);
  const {width, height} = this.menuEle.getBoundingClientRect();
  const left = posX + width <= viewportWidth ? posX : posX - width;
  const top = posY + height <= viewportHeight ? posY : posY - height;
  this.menuEle.style.left = Math.max(0, Math.min(left, viewportWidth - width)) + "px";
  this.menuEle.style.top = Math.max(0, Math.min(top, viewportHeight - height)) + "px";
}

function onTagClicked(tagName)
{
  searchField.value = tagName;
  fetch_tracks("matching_tracks", tagName, 0);
}
function search_keyup(eventObj)
{
  var searchSubject = searchField.value;
  if(2 < searchSubject.length)
  {
    fetch_tracks("matching_tracks", searchSubject, 0);
  } else if(eventObj && "Enter" == eventObj.code)
  {
    removeChilds(searchListWrapper);
  }
}
function fetchPopular() { fetch_tracks("popular", "brief_all", 0); }
function fetch_tracks(methodName, methodParam, offset)
{
  var ajax = new XMLHttpRequest();
  ajax.open("GET", "?ajax&" + encodeURIComponent(methodName) + "=" + encodeURIComponent(methodParam) + "&matching_offset=" + encodeURIComponent(offset));
  ajax.setRequestHeader("Accept", "application/json");
  ajax.addEventListener("load", function(param) {
    console.log("Request for " + methodName + "=" + methodParam + " took " + (((new Date()).getTime() - param.target.requestSendedTime)/1000) + " seconds");
    process_matching_tracks(methodName, methodParam, param.target.responseText, param.target.requestSendedTime);
   });
  ajax.requestSendedTime = (new Date()).getTime();
  ajax.send();
}
function Tracklist(methodName, methodParam, tracklistJSON, requestSendedTime)
{
  this.tracks = new Array();
  this.pageLimit = 100;
  this.pageOffset = 0;
  this.matchCount = 0;
  this.requestSendedTime = requestSendedTime;
  this.getMethod = methodName;
  this.getParam = methodParam;
  if(tracklistJSON.success)
  {
    this.matchCount = tracklistJSON.countMatches;
    this.pageOffset = tracklistJSON.offsetMatches;
    this.pageLimit  = tracklistJSON.pageLimit;
    for(var i = 0; i < tracklistJSON.matches.length; ++i)
    {
      this.tracks.push(new TrackClass(tracklistJSON.matches[i].id, tracklistJSON.matches[i].type, tracklistJSON.matches[i].name, tracklistJSON.matches[i].countPlayed, tracklistJSON.matches[i].tags, tracklistJSON.matches[i].length));
    }
  }
  this.assumeSearchList = function()
  {
    const wrapper = searchListWrapper;
    removeChilds(wrapper);
    const description = describeSearchResults(this.getMethod, this.getParam, this.matchCount);
    if(description)
    {
      advancedCreateElement("div", wrapper, "search_list_description", undefined, description);
    }
    renderSearchPagination(wrapper, this);
    for(const track of this.tracks)
    {
      renderSearchTrack(wrapper, track);
    }
  };
}

function describeSearchResults(method, param, count)
{
  var searchDescription = "";
  if("matching_tracks" == method)
  {
    searchDescription = "" + count + " result" + (1 != count ? "s" : "") + " for \"" + param + "\"";
  } else if("popular" == method || "newest" == method)
  {
    if("playlist" == param)
    {
      searchDescription = "" + count + " playlist" + ( 1!= count ? "s" : "") + " found";
    } else if("file" == param)
    {
      searchDescription = "" + count + " track" + ( 1!= count ? "s" : "") + " found";
    } else if("all" == param)
    {
      searchDescription = "" + count + " match" + ( 1!= count ? "es" : "") + " found";
    }
  }

  return searchDescription;
}

function getSearchPageNumbers(curPage, maxPages)
{
  const pages = [];
  for(let page = Math.max(0, curPage - 2); page <= Math.min(maxPages - 1, curPage + 2); ++page)
  {
    pages.push(page);
  }
  if(pages.length <= 1) return [];
  if(pages[0] > 0) pages.unshift(0);
  if(pages[pages.length - 1] < maxPages - 1) pages.push(maxPages - 1);
  return pages;
}

function renderSearchPagination(wrapper, tracklist)
{
  const {matchCount, pageLimit, pageOffset, getMethod, getParam} = tracklist;
  if(!(matchCount > pageLimit)) return;

  const curPage = Math.floor(pageOffset / pageLimit);
  const maxPages = Math.ceil(matchCount / pageLimit);
  const showPages = getSearchPageNumbers(curPage, maxPages);
  if(showPages.length === 0) return;

  var pageNumEle = document.createElement("div");
  pageNumEle.setAttribute("class", "paging_wrapper");
  for(var i = 0; i < showPages.length; ++i)
  {
    var fillerEle = document.createElement("span");
    fillerEle.setAttribute("class", "paging_filler");
    if(0 < i && 1 < Math.abs(showPages[i] - showPages[i - 1]))
    {
      var fillerLink = advancedCreateElement("a", fillerEle, undefined, undefined, "...");
      fillerLink.addEventListener("click", () => {
        const desiredPage = parseInt(prompt("Which page is to be loaded? (maximum " + maxPages + ")", curPage + 1));
        if(0 < desiredPage && desiredPage <= maxPages)
        {
          fetch_tracks(getMethod, getParam, (desiredPage - 1) * pageLimit);
        }
      });
    } else
    {
      fillerEle.appendChild(document.createTextNode("  "));
    }
    pageNumEle.appendChild(fillerEle);
    var curPageNumEle = document.createElement("a");
    var className = "paging_button";
    if(0 == i) className += " paging_button_first";
    if((showPages.length - 1) == i) className += " paging_button_last";
    if(showPages[i] == curPage) className += " paging_button_current";
    curPageNumEle.setAttribute("class", className);
    if(showPages[i] != curPage)
    {
      const pageOffset = showPages[i] * pageLimit;
      curPageNumEle.setAttribute("href", "#");
      curPageNumEle.addEventListener("click", (event) => {
        event.preventDefault();
        fetch_tracks(getMethod, getParam, pageOffset);
      });
    }
    curPageNumEle.appendChild(document.createTextNode("" + (showPages[i] + 1)));
    curPageNumEle.setAttribute("title", "Show page " + (showPages[i] + 1));
    pageNumEle.appendChild(curPageNumEle);
  }
  var trailingEle = document.createElement("span");
  trailingEle.setAttribute("class", "paging_trailing");
  pageNumEle.appendChild(trailingEle);
  wrapper.appendChild(pageNumEle);
}

function renderSearchTrack(wrapper, track)
{
  const divEle = advancedCreateElement("div", wrapper, "search_list_element");
  const linkEle = advancedCreateElement("a", divEle, "search_list_link", undefined, track.beautifiedName);
  linkEle.setAttribute("href", "#");
  divEle.addEventListener("click", (event) => {
    event.preventDefault();
    searchTrackLeftclicked(track.id, track.type, track.name);
  });
  linkEle.setAttribute("title", "Enqueue: " + track.beautifiedName);
  divEle.addEventListener("contextmenu", (event) => {
    event.preventDefault();
    searchTrackRightclicked(event, divEle, track.id, track.type, track.name);
  });
  const tags = track.tags.filter(Boolean);
  if(tags.length)
  {
    const tagList = advancedCreateElement("div", divEle, "search_list_tags");
    for(const tagName of tags)
    {
      const tag = advancedCreateElement("button", tagList, "search_list_tag", undefined, tagName);
      tag.type = "button";
      tag.title = 'Search for "' + tagName + '"';
      const searchTag = (event) => {
        event.stopPropagation();
        event.preventDefault();
        onTagClicked(tagName);
      };
      tag.addEventListener("click", searchTag);
      tag.addEventListener("contextmenu", searchTag);
    }
  }
  var bottomMarginEle = document.createElement("div");
  bottomMarginEle.setAttribute("class", "search_list_bottom_margin");
  if(0 < track.length)
  {
    var durationEle = document.createElement("div");
    durationEle.setAttribute("class", "search_list_duration");
    durationEle.appendChild(document.createTextNode(formatDuration(track.length)));
    bottomMarginEle.appendChild(durationEle);
  }
  var countPlayedEle = document.createElement("div");
  countPlayedEle.setAttribute("class", "search_list_count_played");
  var playedText = "";
  if(1 > track.countPlayed)
  {
    playedText = "not yet played";
  } else if (1 == track.countPlayed)
  {
    playedText = "1 time played";
  } else
  {
    playedText = track.countPlayed + " times played";
  }
  countPlayedEle.appendChild(document.createTextNode(playedText));
  bottomMarginEle.appendChild(countPlayedEle);
  divEle.appendChild(bottomMarginEle);
}

function formatDuration(allSeconds)
{
  var durationText = "";
  var hours = Math.floor(allSeconds / 3600),
      minutes = Math.floor(allSeconds % 3600 / 60),
      seconds = Math.floor(allSeconds % 60);
  if(0 < hours)
  {
    durationText = hours + ":";
  }
  durationText += (minutes < 10 ? ("0" + minutes) : minutes) + ":" + (seconds < 10 ? ("0" + seconds) : seconds);
  return durationText;
}
function formatSize(bytesize)
{
  var units = ["B", "KB", "MB", "GB", "TB", "EB", "ZB"];
  var curUnit = 1;
  var i = 0;
  for(; i < units.length; ++i)
  {
    if((curUnit * 2048) < bytesize)
    {
      curUnit *= 1024;
    } else
    {
      break;
    }
  }
  return (new Number(bytesize / curUnit)).toFixed(3) + " " + units[i];
}
function process_matching_tracks(methodName, methodParam, responseText, requestSendedTime)
{
  if(currentTracklist && currentTracklist.requestSendedTime > requestSendedTime)
  {
    return;
  }
  removeChilds(searchListWrapper);
  let responseJSON;
  if(responseText.trim())
  {
    try
    {
      responseJSON = JSON.parse(responseText);
    } catch(error)
    {
      console.error("Could not parse the search response.", error);
    }
  }
  if(!hasToHandleAjaxFailure(responseJSON))
  {
    currentTracklist = new Tracklist(methodName, methodParam, responseJSON, requestSendedTime);
    currentTracklist.assumeSearchList();
  }
}
function searchTrackRightclicked(evt, row, trackId, trackType, trackName)
{
  if("file" == trackType)
  {
    new ContextMenuClass(evt.clientX, evt.clientY, row, [
        ["Enqueue", undefined],
        ["⤷ as last", function(trackId,trackName){ return function(evt) {
          playlistObj.enqueueLast(trackId, trackType, trackName);
          if(1 == playlistObj.length())
          {
            playlistObj.play();
          }
        }; }(trackId, trackName)],
        [ "⤷ as next", function(trackId,trackName){ return function(evt) {
          playlistObj.enqueueNext(trackId, trackType, trackName);
          if(1 == playlistObj.length())
          {
            playlistObj.play();
          }
        }; }(trackId, trackName)],
        [ "⤷ as first", function(trackId,trackName){ return function(evt) {
          playlistObj.enqueueAt(trackId, trackType, trackName, 0);
          if(1 == playlistObj.length(), 0)
          {
            playlistObj.play();
          }
        }; }(trackId, trackName)],
          ["Play", function(trackId,trackName){ return function(evt) {
          playlistObj.clearPlaylist();
          playlistObj.enqueueLast(trackId, trackType, trackName);
          playlistObj.play();
        }; }(trackId, trackName)]
      ]);
  } else if("playlist" == trackType)
  {
    new ContextMenuClass(evt.clientX, evt.clientY, row, [
          ["Play", function(trackId,trackName){ return function(evt) {
          playlistObj.clearPlaylist();
          playlistObj.enqueueLast(trackId, trackType, trackName);
          playlistObj.play();
        }; }(trackId, trackName)],
        ["Enqueue", function(trackId,trackName){ return function(evt) {
          playlistObj.enqueueLast(trackId, trackType, trackName);
          if(1 == playlistObj.length())
          {
            playlistObj.play();
          }
        }; }(trackId, trackName)],
        [ "Enqueue Next", function(trackId,trackName){ return function(evt) {
          playlistObj.enqueueNext(trackId, trackType, trackName);
          if(1 == playlistObj.length())
          {
            playlistObj.play();
          }
        }; }(trackId, trackName)]
      ]);
  }
}
function searchTrackLeftclicked(trackId, trackType, trackName)
{
  if("file" == trackType)
  {
    playlistObj.enqueueLast(trackId, trackType, trackName);
    if(1 == playlistObj.length())
    {
      playlistObj.play();
    }
  } else if("playlist" == trackType)
  {
    playlistObj.clearPlaylist();
    playlistObj.enqueueLast(trackId, trackType, trackName);
    playlistObj.play();
  }
}
function hasToHandleAjaxFailure(parsedJSON)
{
  if(parsedJSON && parsedJSON.success === true && Array.isArray(parsedJSON.matches))
  {
    return false;
  }
  if(parsedJSON && (parsedJSON.authenticated === false ||
    (parsedJSON.authenticated === undefined && parsedJSON.failure_reason === "no password cookie")))
  {
    new ContextMenuClass(Math.floor(window.innerWidth / 2), Math.floor(window.innerHeight / 2), null, [
      ["Ajax Error", undefined],
      ["Enter pwd", function () {
        var pwd = prompt("Enter password");
        var req = new XMLHttpRequest();
        req.open("GET", "?access_allow_cookies&access_pwd=" + encodeURIComponent(pwd));
        req.send();
      }]
    ]);
  } else
  {
    const message = parsedJSON && (parsedJSON.error_message || parsedJSON.failure_reason);
    searchListWrapper.appendChild(document.createTextNode(message || "Could not load search results."));
  }
  return true;
}
function advancedCreateElement(tagName, parentNode, className, styles, text)
{
  if(!tagName)
  {
    return;
  }
  var ele = document.createElement(tagName);
  if(className)
  {
    ele.setAttribute("class", className);
  }
  if(styles)
  {
    ele.setAttribute("style", styles);
  }
  if(text)
  {
    ele.appendChild(document.createTextNode(text));
  }
  if(parentNode)
  {
    ele = parentNode.appendChild(ele);
  } else
  {
    ele = BODY.appendChild(ele);
  }
  return ele;
}
function removeChilds(parentNode)
{
  for(var i = parentNode.childNodes.length - 1; i >= 0; i--)
  {
    parentNode.removeChild(parentNode.childNodes[i]);
  }
}
function basename(filepath)
{
  var matchEnd = filepath.match(/[^/]+$/);
  if(matchEnd && matchEnd.length)
  {
    return matchEnd[0];
  } else {
    return filepath;
  }
}
function beautifySongName(filename)
{
  var beautified = filename.replace(/\.[a-zA-Z0-9]{1,6}$/, "");
  beautified = beautified.replace(/_id[-_a-zA-Z0-9]{4,15}$/, "");
  beautified = beautified.replace(/_/g, " ");
  beautified = beautified.replace(/^ +/g, "");
  beautified = beautified.replace(/ +$/g, "");
  beautified = beautified.replace(/ HD$/i, "");
  beautified = beautified.replace(/ []$/, "");
  beautified = beautified.replace(/Official Music Video$/i, "");
  beautified = beautified.replace(/Music Video$/i, "");
  beautified = beautified.replace(/Official Video$/i, "");
  beautified = beautified.replace(/Official Video HQ$/i, "");
  beautified = beautified.replace(/Original HQ$/i, "");
  beautified = beautified.replace(/Official Video VOD$/i, "");
  beautified = beautified.replace(/Videoclip$/i, "");
  beautified = beautified.replace(/\(official\) /i, "");
  var withoutLeadingNumbers = beautified.replace(/^[0-9]{1,4} ?(- )?/, "");
  if(1 < withoutLeadingNumbers.length)  beautified = withoutLeadingNumbers;
  beautified = beautified.replace(/^[-~.] */, "");
  return beautified;
}
function handle_global_keydown(evt)
{
  // Let form controls handle their own key presses.
  if(evt && evt.target && (evt.target.tagName == "INPUT" || evt.target.tagName == "BUTTON"))
  {
    return;
  } else
  {
    if(evt.keyCode)
    {
      if(32 == evt.keyCode)
      {
        playlistObj.togglePlayPause();
        evt.preventDefault()
      }
    }
  }
}
document.addEventListener("DOMContentLoaded", init);
document.addEventListener("keypress", handle_global_keydown);
