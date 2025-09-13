// 音频控制功能
let audioPlaying = false;
let audioElement = null;
let userInteracted = false;

// 初始化音频控制
function initAudioControl() {
    audioElement = document.getElementById("Hello_Audio");
    
    if (!audioElement) {
        console.error('找不到音频元素');
        return;
    }
    
    // 设置音量
    audioElement.volume = 0.3;
    
    // 监听音频加载事件
    audioElement.addEventListener('loadeddata', function() {
        console.log('音频加载完成');
    });
    
    // 监听音频播放结束事件
    audioElement.addEventListener('ended', function() {
        // 由于设置了loop属性，这个事件通常不会触发
        console.log('音频播放结束');
    });
    
    // 监听音频错误事件
    audioElement.addEventListener('error', function(e) {
        console.error('音频加载失败:', e);
        updateAudioButton(false, true);
    });
    
    // 监听用户首次交互
    document.addEventListener('click', function() {
        if (!userInteracted) {
            userInteracted = true;
            // 用户首次点击后，显示温和的音频提示
            showAudioWelcome();
        }
    }, { once: true });
}

// 显示音频欢迎提示
function showAudioWelcome() {
    // 延迟一秒显示提示，让用户适应
    setTimeout(() => {
        const toast = document.createElement('div');
        toast.className = 'audio-welcome-toast';
        toast.innerHTML = `
            <i class="fas fa-music"></i>
            <span>点击音符图标播放背景音乐</span>
        `;
        toast.style.cssText = `
            position: fixed;
            top: 120px;
            right: 20px;
            background: linear-gradient(135deg, #9b59b6, #8e44ad);
            color: white;
            padding: 12px 15px;
            border-radius: 8px;
            z-index: 10000;
            font-size: 0.9rem;
            box-shadow: 0 4px 20px rgba(0, 0, 0, 0.2);
            animation: slideInRight 0.5s ease;
            display: flex;
            align-items: center;
            gap: 8px;
            cursor: pointer;
            transition: all 0.3s ease;
            max-width: 250px;
        `;
        
        // 点击提示时直接播放音乐
        toast.addEventListener('click', function() {
            playAudio();
            document.body.removeChild(toast);
        });
        
        // 悬停效果
        toast.addEventListener('mouseenter', function() {
            this.style.transform = 'translateY(-2px)';
            this.style.boxShadow = '0 6px 25px rgba(0, 0, 0, 0.3)';
        });
        
        toast.addEventListener('mouseleave', function() {
            this.style.transform = 'translateY(0)';
            this.style.boxShadow = '0 4px 20px rgba(0, 0, 0, 0.2)';
        });
        
        document.body.appendChild(toast);
        
        // 5秒后自动淡出
        setTimeout(() => {
            if (toast.parentNode) {
                toast.style.animation = 'slideOutRight 0.5s ease';
                setTimeout(() => {
                    if (toast.parentNode) {
                        document.body.removeChild(toast);
                    }
                }, 500);
            }
        }, 5000);
    }, 1000);
}

// 切换音频播放状态
function toggleAudio() {
    if (!audioElement) {
        console.error('音频元素未初始化');
        return;
    }
    
    if (!userInteracted) {
        userInteracted = true;
    }
    
    if (audioPlaying) {
        pauseAudio();
    } else {
        playAudio();
    }
}

// 播放音频
function playAudio() {
    if (!audioElement || !userInteracted) {
        return;
    }
    
    audioElement.play().then(() => {
        audioPlaying = true;
        updateAudioButton(true);
        console.log('音频开始播放');
    }).catch((error) => {
        console.error('音频播放失败:', error);
        updateAudioButton(false, true);
        
        // 显示友好的错误提示
        showAudioError();
    });
}

// 暂停音频
function pauseAudio() {
    if (audioElement) {
        audioElement.pause();
        audioPlaying = false;
        updateAudioButton(false);
        console.log('音频已暂停');
    }
}

// 更新音频按钮状态
function updateAudioButton(isPlaying, hasError = false) {
    const audioIcon = document.getElementById('audioIcon');
    const audioBtn = document.getElementById('audioControlBtn');
    
    if (!audioIcon || !audioBtn) {
        return;
    }
    
    if (hasError) {
        audioIcon.className = 'fas fa-volume-mute';
        audioBtn.title = '音频加载失败';
        audioBtn.style.opacity = '0.5';
    } else if (isPlaying) {
        audioIcon.className = 'fas fa-volume-up';
        audioBtn.title = '点击暂停背景音乐';
        audioBtn.style.opacity = '1';
        audioBtn.classList.add('audio-playing');
    } else {
        audioIcon.className = 'fas fa-volume-off';
        audioBtn.title = '点击播放背景音乐';
        audioBtn.style.opacity = '1';
        audioBtn.classList.remove('audio-playing');
    }
}

// 显示音频错误提示
function showAudioError() {
    // 创建临时提示
    const toast = document.createElement('div');
    toast.className = 'audio-error-toast';
    toast.textContent = '音频播放失败，请检查浏览器设置';
    toast.style.cssText = `
        position: fixed;
        top: 80px;
        right: 20px;
        background: rgba(231, 76, 60, 0.9);
        color: white;
        padding: 10px 15px;
        border-radius: 5px;
        z-index: 10000;
        font-size: 0.9rem;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.2);
        animation: slideInRight 0.3s ease;
    `;
    
    document.body.appendChild(toast);
    
    // 3秒后自动移除
    setTimeout(() => {
        if (toast.parentNode) {
            toast.style.animation = 'slideOutRight 0.3s ease';
            setTimeout(() => {
                document.body.removeChild(toast);
            }, 300);
        }
    }, 3000);
}

// 设置音量
function setVolume(volume) {
    if (audioElement) {
        audioElement.volume = Math.max(0, Math.min(1, volume));
    }
}

// 导出函数以便在其他地方使用
window.initAudioControl = initAudioControl;
window.toggleAudio = toggleAudio;
window.playAudio = playAudio;
window.pauseAudio = pauseAudio;
window.setVolume = setVolume;
