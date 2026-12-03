<?php

$access_granted = false;
$access_setcookie = false;
$redirect_request = false;
if(isset($_GET['access_pwd']) && 0 === strcmp($CONFIG_VAR['ACCESS_PWD'], $_GET['access_pwd']) && isset($_GET['access_allow_cookies']))
{
    $access_granted = true;
    $access_setcookie = true;
}
if(isset($_POST['access_pwd']) && 0 === strcmp($CONFIG_VAR['ACCESS_PWD'], $_POST['access_pwd']) && isset($_POST['access_allow_cookies']))
{
    $access_granted = true;
    $access_setcookie = true;
    $redirect_request = true;
}
if(isset($_COOKIE['access_pwd']) && 0 === strcmp($CONFIG_VAR['ACCESS_PWD'], $_COOKIE['access_pwd']))
{
    $access_granted = true;
}
if($access_granted)
{
    if($redirect_request)
    {
        header('HTTP/1.1 303 See other');
        header('Location: ?');
    }
    if($access_setcookie)
    {
        setcookie('access_pwd', $CONFIG_VAR['ACCESS_PWD'], time() + 86400 * 7);
    }
    if(isset($_COOKIE['session_id']))
    {
        $SESSION_ID = $_COOKIE['session_id'];
    } else
    {
        $SESSION_ID = gen_pwd(32, false);
    }
    setcookie('session_id', $SESSION_ID, time() + 86400 * 30);
    if($redirect_request)
    {
        exit(0);
    }
} else
{
    if(isset($_GET['ajax']))
    {
        header('Content-Type: application/json; charset=UTF-8');
        echo '{"success": false, "authenticated": false, "failure_reason": "no password cookie" }';
        exit(0);
    } else
    {
?>
<!DOCTYPE html>
<html>
<head>
<meta charset="utf8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Password Prompt</title>
<style type="text/css">
.pw_wrapper {
  max-width: 35rem;
  margin: clamp(1rem, 10vh, 6rem) auto 0;
}
.pw_wrapper fieldset {
  min-width: 0;
}
.pw_wrapper input[type="password"] {
  box-sizing: border-box;
  max-width: 100%;
  font-size: 1rem;
}
</style>
</head>
<body>
<div class="pw_wrapper">
<fieldset>
<legend>Password:</legend>
<form method="POST" action="" onsubmit="return document.getElementById('access_allow_cookies').checked;">
<input type="checkbox" name="access_allow_cookies" id="access_allow_cookies" onchange="document.getElementById('form_submit').disabled=!this.checked; return true;"/>
<label for="access_allow_cookies">Allow cookies</label><br/>
<input type="password" name="access_pwd" size="30" />
<input type="submit" id="form_submit" disabled="disabled" />
<script type="text/javascript">document.getElementById("access_allow_cookies").checked=false;</script>
</form>
</fieldset>
</div>
</body>
</html>
<?php
        exit(0);
    }
}

?>
