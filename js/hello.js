/**
 * 背景音乐控制模块
 * - 按需加载音频（配合 HTML preload="none"），避免拖慢首屏
 * - 无侵入式交互：仅在用户主动点击 BGM 按钮时播放/暂停
 */
(function () {
    let audioPlaying = false;
    let audioElement = null;

    function initAudioControl() {
        audioElement = document.getElementById('Hello_Audio');
        if (!audioElement) return;

        audioElement.volume = 0.3;
        updateAudioButton(false);

        audioElement.addEventListener('error', () => {
            audioPlaying = false;
            updateAudioButton(false, true);
        });

        audioElement.addEventListener('pause', () => {
            audioPlaying = false;
            updateAudioButton(false);
        });

        audioElement.addEventListener('play', () => {
            audioPlaying = true;
            updateAudioButton(true);
        });
    }

    function toggleAudio() {
        if (!audioElement) initAudioControl();
        if (!audioElement) return;

        if (audioPlaying) {
            pauseAudio();
        } else {
            playAudio();
        }
    }

    function playAudio() {
        if (!audioElement) return;

        audioElement.play().then(() => {
            audioPlaying = true;
            updateAudioButton(true);
            if (typeof window.showToast === 'function') {
                window.showToast('背景音乐已开启', 'info');
            }
        }).catch(() => {
            audioPlaying = false;
            updateAudioButton(false, true);
            if (typeof window.showToast === 'function') {
                window.showToast('音频播放失败，请检查浏览器权限', 'error');
            }
        });
    }

    function pauseAudio() {
        if (!audioElement) return;
        audioElement.pause();
        audioPlaying = false;
        updateAudioButton(false);
    }

    function updateAudioButton(isPlaying, hasError = false) {
        const audioBtn = document.getElementById('audioControlBtn');
        const audioIcon = document.getElementById('audioIcon');
        const audioLabel = document.getElementById('audioLabel');
        if (!audioBtn || !audioIcon) return;

        audioBtn.setAttribute('aria-pressed', String(isPlaying));

        if (hasError) {
            audioIcon.className = 'fas fa-volume-xmark';
            audioBtn.title = '音频加载失败';
            audioBtn.classList.remove('audio-playing');
            if (audioLabel) audioLabel.textContent = 'BGM';
            return;
        }

        if (isPlaying) {
            audioBtn.title = '点击暂停背景音乐';
            audioBtn.setAttribute('aria-label', '暂停背景音乐');
            audioBtn.classList.add('audio-playing');
            if (audioLabel) audioLabel.textContent = '播放中';
        } else {
            audioIcon.className = 'fas fa-music';
            audioBtn.title = '点击播放背景音乐';
            audioBtn.setAttribute('aria-label', '播放背景音乐');
            audioBtn.classList.remove('audio-playing');
            if (audioLabel) audioLabel.textContent = 'BGM';
        }
    }

    function setVolume(volume) {
        if (audioElement) {
            audioElement.volume = Math.max(0, Math.min(1, Number(volume) || 0));
        }
    }

    window.initAudioControl = initAudioControl;
    window.toggleAudio = toggleAudio;
    window.playAudio = playAudio;
    window.pauseAudio = pauseAudio;
    window.setVolume = setVolume;
})();
