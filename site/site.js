// Hero: video opens paused at 6 s; the range seeks, the button plays/pauses.
const v = document.getElementById('promo'), seek = document.getElementById('seek'), play = document.getElementById('play');
v.addEventListener('loadedmetadata', () => { seek.max = v.duration.toFixed(1); v.currentTime = +seek.value; });
seek.addEventListener('input', () => { v.currentTime = +seek.value; });
v.addEventListener('timeupdate', () => { if (!v.paused) seek.value = v.currentTime; });
const setPlay = (on) => { play.setAttribute('aria-pressed', on); play.textContent = on ? 'ডেমো থামান' : 'ডেমো চালান'; };
play.addEventListener('click', () => { v.paused ? v.play() : v.pause(); });
v.addEventListener('play', () => setPlay(true));
v.addEventListener('pause', () => setPlay(false));
v.addEventListener('ended', () => setPlay(false));
// Light/dark sample.
const mode = document.getElementById('mode'), swap = document.querySelector('.swap');
mode.addEventListener('click', () => {
  const dark = swap.dataset.mode !== 'dark';
  swap.dataset.mode = dark ? 'dark' : 'light';
  mode.setAttribute('aria-pressed', dark);
  mode.textContent = dark ? 'লাইট মোড দেখুন' : 'ডার্ক মোড দেখুন';
});
