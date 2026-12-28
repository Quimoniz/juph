<div class="content_wrapper">
<div class="left_wrapper">
<img id="juff_img" src="img/logo.png" width="178" height="200" alt="juph logo"/><br/>
<div id="audio_caption">
</div>
<div id="audio_subcaption">
</div>
<audio id="audio_player" controls>
</audio>
<form id="sleep_timer">
  <label>Sleep timer <input type="number" min="1" max="1440" required value="30" name="minutes"> min</label>
  <button type="submit">Start</button>
  <button type="button" hidden>Cancel</button>
  <output></output>
</form>
<div id="playlist_wrapper">
</div>
</div>
<nav class="options_wrapper" aria-label="Player panes"></nav>
<div class="multi_pane_wrapper">
<label for="search_input" class="search_label">Search:</label><br/>
<input type="text" id="search_input" class="search_input" size="20" />
<div id="search_list_wrapper" class="search_list_wrapper">
</div>
</div>
</div>
<footer class="footer_wrapper">
<div class="footer_status">
&nbsp;
</div>
<div class="bugreport_wrapper">
<a class="bugreport_link" target="_blank" href="http://resonanzkaska.de/bugreport/?subject=juph">Bugreport</a>
</div>
</footer>
