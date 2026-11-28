/**
 * MSFXP 服务器官网核心脚本
 * 统一配置区：如需修改服务器节点、版本或下载地址，只需编辑下方 SITE_CONFIG 即可。
 */
const SITE_CONFIG = {
    refreshIntervalMs: 15000, // 实时轮询间隔（页面切到后台自动暂停，切回立即刷新）
    fetchTimeoutMs: 4500,
    galleryIntervalMs: 5500,
    defaultVersion: '1.26.60',
    // 网易版联机房间实时接口（由 NEMCBridge Webhook 推送到 Cloudflare Worker）
    neteaseRoomApi: 'https://msfxp.ucket.top/api/netease/room',
    servers: [
        {
            id: 'main-nethernet',
            name: '智能多线节点',
            serverName: 'MSFXP Survival',
            ip: 'msfxp.ucket.top',
            port: '443',
            type: 'nethernet', // 通过 https://{ip}:{port}/v1/join 直查 NetherNet 状态
            badge: 'IPv6 + 多线自动选路'
        }
    ],
    downloads: {
        android: {
            title: 'Android 版',
            version: 'Minecraft 1.20.15.01 APK',
            icon: 'fab fa-android',
            desc: '适用于 Android 设备，安装后可直接运行。安装前请确认已开启“允许安装未知来源应用”。',
            links: [
                { name: '加速镜像线路 1', url: 'https://github.akams.cn/https://github.com/yuexps/MSFXP-Web/releases/download/Minecraft/Android.Minecraft_1.20.15.01.APK' },
                { name: '加速镜像线路 2', url: 'https://tvv.tw/https://github.com/yuexps/MSFXP-Web/releases/download/Minecraft/Android.Minecraft_1.20.15.01.APK' },
                { name: '加速镜像线路 3', url: 'https://ghfast.top/https://github.com/yuexps/MSFXP-Web/releases/download/Minecraft/Android.Minecraft_1.20.15.01.APK' }
            ]
        },
        ios: {
            title: 'iOS 版',
            version: 'Minecraft 1.20.13 IPA',
            icon: 'fab fa-apple',
            desc: '适用于 iPhone / iPad 设备，需配合 AltStore、SideStore 或巨魔等签名工具安装。',
            links: [
                { name: '加速镜像线路 1', url: 'https://github.akams.cn/https://github.com/yuexps/MSFXP-Web/releases/download/Minecraft/iOS.Minecraft_1.20.13.ipa' },
                { name: '加速镜像线路 2', url: 'https://tvv.tw/https://github.com/yuexps/MSFXP-Web/releases/download/Minecraft/iOS.Minecraft_1.20.13.ipa' },
                { name: '加速镜像线路 3', url: 'https://ghfast.top/https://github.com/yuexps/MSFXP-Web/releases/download/Minecraft/iOS.Minecraft_1.20.13.ipa' }
            ]
        },
        windows: {
            title: 'Windows 版',
            version: 'Minecraft 1.20.15 UWP 应用包',
            icon: 'fab fa-windows',
            desc: '适用于 Windows 10 / 11 系统，下载后右键安装包选择“安装”，或通过正版启动器更新至最新版本。',
            links: [
                { name: '加速镜像线路 1', url: 'https://github.akams.cn/https://github.com/yuexps/MSFXP-Web/releases/download/Minecraft/Windows.MinecraftUWP_1.20.15.Appx' },
                { name: '加速镜像线路 2', url: 'https://tvv.tw/https://github.com/yuexps/MSFXP-Web/releases/download/Minecraft/Windows.MinecraftUWP_1.20.15.Appx' },
                { name: '加速镜像线路 3', url: 'https://ghfast.top/https://github.com/yuexps/MSFXP-Web/releases/download/Minecraft/Windows.MinecraftUWP_1.20.15.Appx' }
            ]
        }
    }
};

// ==================== 运行时状态 ====================
const serverStates = SITE_CONFIG.servers.map(cfg => ({
    ...cfg,
    status: 'loading',
    delay: null,
    data: null
}));

let currentServerIndex = 0;
let currentSlide = 0;
let galleryTimer = null;
let statusTimer = null;
let lastUpdatedAt = null;
let isRefreshingStatus = false;
let neteaseRoomState = {
    status: 'loading', // loading | online | offline
    online: false,
    roomId: '',
    roomName: '樱花庄',
    hasPassword: false,
    password: '',
    players: 0,
    maxPlayers: 0,
    updatedAt: null
};

// ==================== 工具函数 ====================
function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function stripMcFormat(text) {
    return String(text || '').replace(/§[0-9a-fklmnor]/gi, '').trim();
}

function formatGamemode(mode) {
    const map = {
        0: '生存模式',
        1: '创造模式',
        2: '冒险模式',
        3: '旁观模式',
        survival: '生存模式',
        creative: '创造模式',
        adventure: '冒险模式',
        spectator: '旁观模式'
    };
    const key = typeof mode === 'string' ? mode.toLowerCase() : mode;
    return map[key] || String(mode || '生存模式');
}

function detectDevice() {
    const ua = navigator.userAgent || '';
    const isAndroid = /android/i.test(ua);
    const isIOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
    const isWindows = /Windows NT/.test(ua);
    const isMac = /Macintosh|MacIntel|MacPPC|Mac68K/.test(ua) && !isIOS;
    return {
        mobile: isAndroid || isIOS,
        android: isAndroid,
        ios: isIOS,
        windows: isWindows,
        mac: isMac
    };
}

async function fetchWithTimeout(url, options = {}, timeoutMs = SITE_CONFIG.fetchTimeoutMs) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const icons = {
        success: 'fa-circle-check',
        error: 'fa-circle-exclamation',
        info: 'fa-circle-info'
    };

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `<i class="fas ${icons[type] || icons.info}" aria-hidden="true"></i><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('is-leaving');
        setTimeout(() => toast.remove(), 220);
    }, 2800);
}

async function copyText(text, successMsg) {
    try {
        if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
        } else {
            const input = document.createElement('textarea');
            input.value = text;
            input.style.position = 'fixed';
            input.style.opacity = '0';
            document.body.appendChild(input);
            input.select();
            document.execCommand('copy');
            input.remove();
        }
        showToast(successMsg || `已复制：${text}`, 'success');
    } catch {
        showToast(`复制失败，请手动复制：${text}`, 'error');
    }
}

// ==================== 服务器状态查询（支持 NetherNet + RakNet） ====================
async function queryNetherNetServer(server) {
    const portPart = String(server.port) === '443' ? '' : `:${server.port}`;
    const endpoint = `https://${server.ip}${portPart}/v1/join`;
    const started = performance.now();

    const resp = await fetchWithTimeout(endpoint, { mode: 'cors', cache: 'no-store' });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

    const delay = Math.max(1, Math.round(performance.now() - started));
    const json = await resp.json();

    return {
        status: 'online',
        host: `${server.ip}:${server.port}`,
        motd: stripMcFormat(json.name) || server.serverName,
        version: json.version || SITE_CONFIG.defaultVersion,
        protocol: json.protocol || '未知',
        players: {
            online: Number(json.players ?? 0),
            max: Number(json.maxPlayers ?? 0)
        },
        gamemode: formatGamemode(json.gameType),
        levelname: stripMcFormat(json.level) || server.serverName,
        delay
    };
}

async function queryRakNetServer(server) {
    const primaryUrl = `https://motd.minebbs.com/api/status?ip=${encodeURIComponent(server.ip)}&port=${encodeURIComponent(server.port)}`;
    const fallbackUrl = `https://motdbe.blackbe.work/api?host=${encodeURIComponent(server.ip)}:${encodeURIComponent(server.port)}`;

    try {
        const resp = await fetchWithTimeout(primaryUrl, { cache: 'no-store' });
        if (!resp.ok) throw new Error(`Primary HTTP ${resp.status}`);
        const data = await resp.json();
        if (data.status !== 'online') throw new Error('offline');

        return {
            status: 'online',
            host: `${server.ip}:${server.port}`,
            motd: stripMcFormat(data.motd || data.pureMotd) || server.serverName,
            version: data.version || '未知',
            protocol: data.protocol || '未知',
            players: {
                online: Number(data.players?.online ?? data.online ?? 0),
                max: Number(data.players?.max ?? data.max ?? 0)
            },
            gamemode: formatGamemode(data.gamemode),
            levelname: stripMcFormat(data.levelname || data.level_name) || server.serverName,
            delay: Number(data.delay) || null
        };
    } catch {
        const resp = await fetchWithTimeout(fallbackUrl, { cache: 'no-store' });
        if (!resp.ok) throw new Error(`Fallback HTTP ${resp.status}`);
        const data = await resp.json();
        if (data.status !== 'online') throw new Error('offline');

        return {
            status: 'online',
            host: `${server.ip}:${server.port}`,
            motd: stripMcFormat(data.motd) || server.serverName,
            version: data.version || '未知',
            protocol: data.agreement || data.protocol || '未知',
            players: {
                online: Number(data.online ?? 0),
                max: Number(data.max ?? 0)
            },
            gamemode: formatGamemode(data.gamemode),
            levelname: stripMcFormat(data.level_name || data.levelname) || server.serverName,
            delay: Number(data.delay) || null
        };
    }
}

async function fetchServerStatus(server) {
    if (server.type === 'nethernet') {
        return queryNetherNetServer(server);
    }
    return queryRakNetServer(server);
}

async function fetchNeteaseRoomStatus() {
    if (!SITE_CONFIG.neteaseRoomApi) return;
    try {
        const resp = await fetchWithTimeout(SITE_CONFIG.neteaseRoomApi, { mode: 'cors', cache: 'no-store' });
        if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
        const data = await resp.json();

        const roomId = data.room_id ? String(data.room_id) : (data.roomId ? String(data.roomId) : '');
        const isOnline = Boolean(data.online) && Boolean(roomId);
        neteaseRoomState = {
            status: isOnline ? 'online' : 'offline',
            online: isOnline,
            roomId,
            roomName: stripMcFormat(data.room_name || data.roomName || data.server_name || '樱花庄'),
            hasPassword: Boolean(data.has_password ?? data.hasPassword),
            password: String(data.password || ''),
            players: Number(data.players ?? 0),
            maxPlayers: Number(data.max_players ?? data.maxPlayers ?? 0),
            updatedAt: data.updated_at || data.updatedAt || null
        };
    } catch {
        neteaseRoomState = {
            ...neteaseRoomState,
            status: 'offline',
            online: false,
            roomId: ''
        };
    }
    renderNeteaseRoom();
}

function renderNeteaseRoom() {
    const dot = document.getElementById('neteaseStatusDot');
    const body = document.getElementById('neteaseRoomBody');
    const heroText = document.getElementById('heroNeteaseRoomText');
    const heroCopyBtn = document.getElementById('heroNeteaseCopyBtn');

    if (dot) {
        dot.className = `status-dot ${neteaseRoomState.status === 'online' ? 'is-online' : (neteaseRoomState.status === 'loading' ? 'is-loading' : 'is-offline')}`;
    }

    if (neteaseRoomState.online && neteaseRoomState.roomId) {
        if (heroText) heroText.textContent = `房间号 ${neteaseRoomState.roomId}`;
        if (heroCopyBtn) heroCopyBtn.disabled = false;

        if (body) {
            const passHtml = neteaseRoomState.hasPassword
                ? (neteaseRoomState.password
                    ? `<button type="button" class="netease-pass-pill" onclick="copyText('${escapeHtml(neteaseRoomState.password)}', '已复制房间密码')" title="点击复制密码"><i class="fas fa-lock" aria-hidden="true"></i> 密码: ${escapeHtml(neteaseRoomState.password)}</button>`
                    : `<span class="netease-pass-pill"><i class="fas fa-lock" aria-hidden="true"></i> 需密码（进群查看）</span>`)
                : `<span class="netease-pass-pill"><i class="fas fa-lock-open" aria-hidden="true"></i> 无密码公开</span>`;

            const updatedLabel = neteaseRoomState.updatedAt
                ? formatTime(new Date(neteaseRoomState.updatedAt))
                : formatTime(lastUpdatedAt);

            body.innerHTML = `
                <div class="netease-room-id-row">
                    <div class="netease-room-id-wrap">
                        <span class="netease-room-name">${escapeHtml(neteaseRoomState.roomName)} · 房间号</span>
                        <code class="netease-room-code">${escapeHtml(neteaseRoomState.roomId)}</code>
                    </div>
                    <button type="button" class="dock-copy-btn" onclick="copyNeteaseRoomId()">
                        <i class="fas fa-copy" aria-hidden="true"></i>
                        <span>复制房间号</span>
                    </button>
                </div>
                <div class="netease-room-meta">
                    ${passHtml}
                    <span>${neteaseRoomState.maxPlayers > 0 ? `房间 ${neteaseRoomState.players}/${neteaseRoomState.maxPlayers} · ` : ''}推送于 ${escapeHtml(updatedLabel)}</span>
                </div>
            `;
        }
        return;
    }

    if (heroText) {
        heroText.textContent = neteaseRoomState.status === 'loading' ? '同步房间号中...' : '暂未开房';
    }
    if (heroCopyBtn) heroCopyBtn.disabled = true;

    if (body) {
        body.innerHTML = `
            <span class="netease-placeholder">
                ${neteaseRoomState.status === 'loading'
                    ? '正在获取网易版房间号...'
                    : '当前暂无在线网易版房间，开房后将自动实时同步房间号。'}
            </span>
        `;
    }
}

function copyNeteaseRoomId() {
    if (!neteaseRoomState.online || !neteaseRoomState.roomId) {
        showToast('当前网易版房间未开启', 'info');
        return;
    }
    copyText(neteaseRoomState.roomId, `已复制网易版房间号：${neteaseRoomState.roomId}`);
}

function showNeteaseGuide() {
    const roomHint = neteaseRoomState.online && neteaseRoomState.roomId
        ? `（当前在线房间号：<code>${escapeHtml(neteaseRoomState.roomId)}</code>）`
        : '';

    const bodyHtml = `
        <p style="font-size:0.86rem;color:var(--ink-soft)">通过 <strong>NEMCBridge</strong> 桥接服务，网易版《我的世界》玩家也可以直接进入 MSFXP 国际服生存世界，无需额外安装国际版客户端。</p>
        <div class="netease-guide-steps">
            <div class="netease-guide-step">
                <span class="step-num">1</span>
                <div>打开网易版《我的世界》，依次点击 <strong>开始游戏 → 联机玩法 → 本地联机</strong>。</div>
            </div>
            <div class="netease-guide-step">
                <span class="step-num">2</span>
                <div>在搜索框输入官网实时显示的 <strong>房间号</strong>${roomHint}即可加入。</div>
            </div>
            <div class="netease-guide-step">
                <span class="step-num">3</span>
                <div>加入房间后即可直接跨服进入 MSFXP 生存世界；如房间设置了白名单或密码，请先加入 QQ 交流群获取。</div>
            </div>
        </div>
        <div class="netease-friend-tip">
            <div><i class="fas fa-user-plus" aria-hidden="true" style="color:var(--sakura);margin-right:6px"></i>为了方便快速找到房间，推荐直接添加 <strong>MSFXP樱花庄</strong> 为好友！</div>
            <button type="button" class="dock-copy-btn" onclick="copyText('MSFXP樱花庄', '已复制好友名称：MSFXP樱花庄')">
                <i class="fas fa-copy" aria-hidden="true"></i>
                <span>复制名称</span>
            </button>
        </div>
    `;
    openModal('neteaseGuideModal', '网易版如何加入 MSFXP', bodyHtml);
}

async function refreshAllServersStatus(showFeedback = false) {
    if (isRefreshingStatus) return;
    isRefreshingStatus = true;

    const refreshBtn = document.getElementById('refreshStatusBtn');
    if (refreshBtn) refreshBtn.classList.add('is-spinning');

    try {
        await Promise.all([
            fetchNeteaseRoomStatus(),
            ...serverStates.map(async (server, idx) => {
                try {
                    const data = await fetchServerStatus(server);
                    server.status = 'online';
                    server.delay = data.delay;
                    server.data = data;
                } catch {
                    server.status = 'offline';
                    server.delay = null;
                    server.data = null;
                }

                // 任意节点返回后立即局部刷新 UI，不等待其他慢节点超时
                lastUpdatedAt = new Date();
                if (idx === currentServerIndex || (serverStates[currentServerIndex]?.status !== 'online' && server.status === 'online')) {
                    if (serverStates[currentServerIndex]?.status !== 'online' && server.status === 'online') {
                        currentServerIndex = idx;
                    }
                    renderCurrentServerCard();
                }
                renderServerSelectors();
                updateHeroBadge();
            })
        ]);

        lastUpdatedAt = new Date();

        // 全部探测完成后，若当前选中节点仍离线则自动切到延迟最低的在线节点
        const bestOnlineIdx = findBestOnlineServerIndex();
        if (serverStates[currentServerIndex]?.status !== 'online' && bestOnlineIdx >= 0) {
            currentServerIndex = bestOnlineIdx;
        }

        renderServerSelectors();
        renderCurrentServerCard();
        updateHeroBadge();

        if (showFeedback) {
            const onlineCount = serverStates.filter(s => s.status === 'online').length;
            showToast(onlineCount > 0 ? `状态已刷新（${onlineCount} 个节点在线）` : '暂未探测到在线节点', onlineCount > 0 ? 'success' : 'info');
        }
    } finally {
        isRefreshingStatus = false;
        if (refreshBtn) refreshBtn.classList.remove('is-spinning');
    }
}

function formatTime(date) {
    if (!date) return '--:--:--';
    return date.toTimeString().slice(0, 8);
}

function findBestOnlineServerIndex() {
    let bestIdx = -1;
    let lowestDelay = Infinity;
    serverStates.forEach((server, idx) => {
        if (server.status === 'online') {
            const d = server.delay ?? 9999;
            if (d < lowestDelay) {
                lowestDelay = d;
                bestIdx = idx;
            }
        }
    });
    return bestIdx;
}

function updateHeroBadge() {
    const badge = document.getElementById('heroStatusBadge');
    const addrText = document.getElementById('heroAddressText');
    const current = serverStates[currentServerIndex] || serverStates[0];

    if (addrText && current) {
        addrText.textContent = `${current.ip}:${current.port}`;
    }
    if (!badge) return;

    const onlineServer = serverStates.find(s => s.status === 'online');
    const isAnyLoading = serverStates.some(s => s.status === 'loading');
    if (onlineServer && onlineServer.data) {
        const { online, max } = onlineServer.data.players;
        badge.innerHTML = `
            <span class="status-dot is-online" aria-hidden="true"></span>
            <span class="hero-badge-text">服务器在线 · ${online}/${max} 人游玩中 · ${escapeHtml(onlineServer.data.version)}</span>
        `;
    } else if (isAnyLoading) {
        badge.innerHTML = `
            <span class="status-dot is-loading" aria-hidden="true"></span>
            <span class="hero-badge-text">正在探测服务器状态...</span>
        `;
    } else {
        badge.innerHTML = `
            <span class="status-dot is-offline" aria-hidden="true"></span>
            <span class="hero-badge-text">MSFXP Survival · 基岩版 ${escapeHtml(SITE_CONFIG.defaultVersion)}</span>
        `;
    }
}

function renderServerSelectors() {
    const container = document.getElementById('serverSelectors');
    if (!container) return;

    // 仅单个节点时隐藏切换栏，界面更简洁；未来新增节点会自动显示
    if (serverStates.length <= 1) {
        container.innerHTML = '';
        container.style.display = 'none';
        return;
    }

    container.style.display = '';
    container.innerHTML = serverStates.map((server, idx) => {
        const isActive = idx === currentServerIndex;
        const statusCls = server.status === 'online' ? 'online' : (server.status === 'offline' ? 'offline' : '');
        return `
            <button type="button"
                    role="tab"
                    aria-selected="${isActive}"
                    class="server-selector ${isActive ? 'active' : ''} ${statusCls}"
                    onclick="switchServer(${idx})">
                <span class="selector-dot" aria-hidden="true"></span>
                <span>${escapeHtml(server.name)}</span>
            </button>
        `;
    }).join('');
}

function renderCurrentServerCard() {
    const container = document.getElementById('motdContainer');
    const server = serverStates[currentServerIndex] || serverStates[0];
    if (!container || !server) return;

    const address = `${server.ip}:${server.port}`;

    if (server.status === 'online' && server.data) {
        const d = server.data;
        const pct = d.players.max > 0 ? Math.min(100, Math.round((d.players.online / d.players.max) * 100)) : 0;

        container.innerHTML = `
            <div class="telemetry-hero-row">
                <div class="telemetry-name">
                    <span class="status-dot is-online" aria-hidden="true"></span>
                    <span>${escapeHtml(d.motd)}</span>
                </div>
                <div class="telemetry-player-big" aria-label="在线人数">
                    <strong>${d.players.online}</strong>
                    <span>/ ${d.players.max}</span>
                </div>
            </div>

            <div class="player-progress" aria-hidden="true">
                <div class="player-progress-fill" style="width:${pct}%"></div>
            </div>

            <div class="telemetry-spec-list">
                <div class="spec-item">
                    <span class="spec-label">游戏版本</span>
                    <span class="spec-value is-mono">MCBE ${escapeHtml(d.version)}</span>
                </div>
                <div class="spec-item">
                    <span class="spec-label">接入线路</span>
                    <span class="spec-value is-good" title="IPv6 直连 + 济南/重庆三线 + 海外自动选路">IPv6 + 多线选路</span>
                </div>
                <div class="spec-item">
                    <span class="spec-label">游戏模式</span>
                    <span class="spec-value">${escapeHtml(d.gamemode)}</span>
                </div>
                <div class="spec-item">
                    <span class="spec-label">协议 / 世界</span>
                    <span class="spec-value is-mono" title="Protocol ${escapeHtml(d.protocol)} · ${escapeHtml(d.levelname)}">P${escapeHtml(d.protocol)} · NetherNet</span>
                </div>
            </div>

            <div class="telemetry-addr-bar">
                <code>${escapeHtml(address)}</code>
                <button type="button" class="dock-copy-btn" onclick="copyText('${escapeHtml(address)}', '已复制服务器地址：${escapeHtml(address)}')">
                    <i class="fas fa-copy" aria-hidden="true"></i>
                    <span>复制</span>
                </button>
            </div>

            <div class="telemetry-actions">
                <button type="button" class="btn-primary" onclick="joinServer(${currentServerIndex})">
                    <i class="fas fa-paper-plane" aria-hidden="true"></i>
                    <span>启动游戏并加入</span>
                </button>
                <button type="button" class="btn-soft" onclick="copyText('${escapeHtml(server.ip)}', '已复制地址，端口为 ${escapeHtml(server.port)}')" title="仅复制域名">
                    <i class="fas fa-link" aria-hidden="true"></i>
                </button>
            </div>

            <div class="status-live-footer">
                <span>每 ${Math.round(SITE_CONFIG.refreshIntervalMs / 1000)} 秒同步</span>
                <span>更新于 ${formatTime(lastUpdatedAt)}</span>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <div class="telemetry-hero-row">
            <div class="telemetry-name">
                <span class="status-dot is-offline" aria-hidden="true"></span>
                <span>${escapeHtml(server.serverName)}</span>
            </div>
            <span class="status-kicker">OFFLINE</span>
        </div>

        <p class="offline-hint">
            当前节点暂未响应，你仍可复制地址或在游戏内直接尝试连接。
        </p>

        <div class="telemetry-addr-bar">
            <code>${escapeHtml(address)}</code>
            <button type="button" class="dock-copy-btn" onclick="copyText('${escapeHtml(address)}', '已复制服务器地址：${escapeHtml(address)}')">
                <i class="fas fa-copy" aria-hidden="true"></i>
                <span>复制</span>
            </button>
        </div>

        <div class="telemetry-actions">
            <button type="button" class="btn-primary" onclick="joinServer(${currentServerIndex})">
                <i class="fas fa-paper-plane" aria-hidden="true"></i>
                <span>尝试加入</span>
            </button>
            <button type="button" class="btn-soft" onclick="refreshAllServersStatus(true)" aria-label="重新探测">
                <i class="fas fa-rotate-right" aria-hidden="true"></i>
            </button>
        </div>
    `;
}

function switchServer(index) {
    if (index < 0 || index >= serverStates.length) return;
    currentServerIndex = index;
    renderServerSelectors();
    renderCurrentServerCard();
    updateHeroBadge();
}

function copyCurrentServerAddress() {
    const server = serverStates[currentServerIndex] || serverStates[0];
    if (!server) return;
    const addr = `${server.ip}:${server.port}`;
    copyText(addr, `已复制 ${server.name} 地址：${addr}`);
}

// ==================== 模态框管理 ====================
function openModal(id, title, bodyHtml) {
    closeActiveModal();
    const backdrop = document.createElement('div');
    backdrop.id = id;
    backdrop.className = 'modal-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', title);
    backdrop.innerHTML = `
        <div class="modal-card">
            <div class="modal-header">
                <h3>${escapeHtml(title)}</h3>
                <button type="button" class="modal-close" onclick="closeActiveModal()" aria-label="关闭窗口">
                    <i class="fas fa-xmark" aria-hidden="true"></i>
                </button>
            </div>
            <div class="modal-body">${bodyHtml}</div>
        </div>
    `;

    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeActiveModal();
    });

    document.body.appendChild(backdrop);
    document.body.classList.add('modal-open');
}

function closeActiveModal() {
    document.querySelectorAll('.modal-backdrop').forEach(el => el.remove());
    const lightbox = document.getElementById('lightbox');
    if (!lightbox || !lightbox.classList.contains('is-open')) {
        document.body.classList.remove('modal-open');
    }
}

// ==================== 加入服务器弹窗 ====================
function joinServer(preferredIndex) {
    const bestOnlineIdx = findBestOnlineServerIndex();
    const recIdx = bestOnlineIdx >= 0 ? bestOnlineIdx : (typeof preferredIndex === 'number' ? preferredIndex : currentServerIndex);

    const optionsHtml = serverStates.map((server, idx) => {
        const isRec = idx === recIdx;
        const address = `${server.ip}:${server.port}`;
        const statusText = server.status === 'online'
            ? (server.type === 'nethernet'
                ? `<span class="ping-good"><i class="fas fa-circle" style="font-size:0.55rem"></i> 在线 · 自动选择最低延迟线路</span>`
                : `<span class="ping-good"><i class="fas fa-circle" style="font-size:0.55rem"></i> 在线${server.delay != null ? ` · ${server.delay} ms` : ''}</span>`)
            : `<span style="color:var(--text-muted)">待连接</span>`;

        return `
            <div class="node-option ${isRec ? 'recommended' : ''}">
                <div class="node-option-info">
                    <div class="node-option-title">
                        <span>${escapeHtml(server.name)}</span>
                        ${isRec ? '<span class="node-badge rec">推荐</span>' : ''}
                        ${server.badge ? `<span class="node-badge ver">${escapeHtml(server.badge)}</span>` : ''}
                        ${server.overseas ? '<span class="node-badge overseas"><i class="fas fa-globe-asia"></i> 海外</span>' : ''}
                    </div>
                    <div class="node-option-addr">${escapeHtml(address)}</div>
                    <div class="node-option-meta">
                        ${statusText}
                        ${server.note ? `<span>${escapeHtml(server.note)}</span>` : ''}
                    </div>
                </div>
                <div class="node-option-actions">
                    <button type="button" class="mini-btn" onclick="copyText('${escapeHtml(address)}', '已复制：${escapeHtml(address)}')">
                        <i class="fas fa-copy" aria-hidden="true"></i>复制
                    </button>
                    <button type="button" class="mini-btn primary" onclick="launchMinecraft(${idx})">
                        <i class="fas fa-play" aria-hidden="true"></i>启动
                    </button>
                </div>
            </div>
        `;
    }).join('');

    openModal(
        'serverSelectModal',
        serverStates.length > 1 ? '选择节点加入服务器' : '加入 MSFXP 服务器',
        `<p style="font-size:0.86rem;color:var(--ink-soft)">点击“启动”会自动呼起 Minecraft 基岩版添加服务器；如未自动打开，可复制地址手动添加（地址：<code>${escapeHtml(serverStates[recIdx]?.ip || '')}</code>，端口：<code>${escapeHtml(serverStates[recIdx]?.port || '')}</code>）。</p>${optionsHtml}`
    );
}

function launchMinecraft(index) {
    const server = serverStates[index] || serverStates[0];
    if (!server) return;

    const encodedName = encodeURIComponent(server.serverName);
    const minecraftUrl = `minecraft://?addExternalServer=${encodedName}|${server.ip}:${server.port}`;

    window.location.href = minecraftUrl;
    showToast(`正在呼起 Minecraft（${server.ip}:${server.port}）`, 'info');
    closeActiveModal();
}

// ==================== 客户端下载弹窗 ====================
function showDownloadOptions() {
    const device = detectDevice();
    const initialPlatform = device.ios || device.mac ? 'ios' : (device.windows ? 'windows' : 'android');

    const macNotice = device.mac
        ? `<div class="notice-box">
               <i class="fas fa-circle-info" aria-hidden="true" style="margin-top:2px"></i>
               <div>检测到你正在使用 Mac，暂无原生基岩版客户端，可通过 <a href="https://playcover.io" target="_blank" rel="noopener noreferrer">PlayCover</a> 运行下方 iOS IPA 安装包。</div>
           </div>`
        : '';

    const bodyHtml = `
        ${macNotice}
        <div class="platform-tabs" role="tablist">
            <button type="button" class="platform-tab" data-platform="android" onclick="renderDownloadPlatform('android')">
                <i class="fab fa-android" aria-hidden="true"></i><span>Android</span>
            </button>
            <button type="button" class="platform-tab" data-platform="ios" onclick="renderDownloadPlatform('ios')">
                <i class="fab fa-apple" aria-hidden="true"></i><span>iOS</span>
            </button>
            <button type="button" class="platform-tab" data-platform="windows" onclick="renderDownloadPlatform('windows')">
                <i class="fab fa-windows" aria-hidden="true"></i><span>Windows</span>
            </button>
        </div>
        <div id="downloadPlatformContent"></div>
    `;

    openModal('downloadModal', '选择 Minecraft 客户端下载', bodyHtml);
    renderDownloadPlatform(initialPlatform);
}

function renderDownloadPlatform(platformKey) {
    const info = SITE_CONFIG.downloads[platformKey];
    const container = document.getElementById('downloadPlatformContent');
    if (!info || !container) return;

    document.querySelectorAll('.platform-tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.platform === platformKey);
    });

    const linksHtml = info.links.map(link => `
        <a href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer" class="mirror-link">
            <span>${escapeHtml(link.name)}</span>
            <i class="fas fa-download" aria-hidden="true"></i>
        </a>
    `).join('');

    container.innerHTML = `
        <div class="platform-card" style="margin-bottom:14px">
            <div class="platform-card-head">
                <div class="platform-card-icon"><i class="${escapeHtml(info.icon)}" aria-hidden="true"></i></div>
                <div>
                    <h4>${escapeHtml(info.title)}</h4>
                    <span>${escapeHtml(info.version)}</span>
                </div>
            </div>
            <p>${escapeHtml(info.desc)}</p>
        </div>
        <div class="mirror-list">${linksHtml}</div>
    `;
}

// ==================== 轮播图与灯箱 ====================
function ensureSlideImageLoaded(slideEl) {
    if (!slideEl) return '';
    const source = slideEl.querySelector('source[data-srcset]');
    if (source) {
        source.srcset = source.getAttribute('data-srcset');
        source.removeAttribute('data-srcset');
    }
    const img = slideEl.querySelector('img[data-src]');
    if (img) {
        img.src = img.getAttribute('data-src');
        img.removeAttribute('data-src');
    }
    const full = slideEl.getAttribute('data-full');
    return full || (slideEl.querySelector('img')?.src || '');
}

function initGallery() {
    const slides = Array.from(document.querySelectorAll('.gallery-item'));
    const thumbsContainer = document.getElementById('galleryDots');
    const stage = document.getElementById('galleryStage');
    if (!slides.length || !thumbsContainer) return;

    thumbsContainer.innerHTML = '';
    slides.forEach((slide, idx) => {
        slide.addEventListener('click', () => openLightbox(idx));

        const thumb = document.createElement('button');
        thumb.type = 'button';
        thumb.className = `gallery-thumb${idx === 0 ? ' active' : ''}`;
        thumb.setAttribute('aria-label', `查看第 ${idx + 1} 张：${slide.dataset.caption || ''}`);
        thumb.innerHTML = `<img src="${escapeHtml(slide.dataset.full || '')}" alt="" loading="lazy" decoding="async">`;
        thumb.addEventListener('click', () => goToSlide(idx));
        thumbsContainer.appendChild(thumb);
    });

    // 悬停暂停自动轮播
    if (stage) {
        stage.addEventListener('mouseenter', stopGalleryAutoplay);
        stage.addEventListener('mouseleave', startGalleryAutoplay);

        // 移动端左右滑动切图
        let touchStartX = 0;
        stage.addEventListener('touchstart', (e) => {
            touchStartX = e.touches[0].clientX;
        }, { passive: true });
        stage.addEventListener('touchend', (e) => {
            const delta = e.changedTouches[0].clientX - touchStartX;
            if (Math.abs(delta) > 45) {
                slideGallery(delta < 0 ? 1 : -1);
            }
        }, { passive: true });
    }

    updateGallery();
    startGalleryAutoplay();
}

function startGalleryAutoplay() {
    stopGalleryAutoplay();
    galleryTimer = setInterval(() => slideGallery(1), SITE_CONFIG.galleryIntervalMs);
}

function stopGalleryAutoplay() {
    if (galleryTimer) {
        clearInterval(galleryTimer);
        galleryTimer = null;
    }
}

function slideGallery(direction) {
    const slides = document.querySelectorAll('.gallery-item');
    if (!slides.length) return;
    currentSlide = (currentSlide + direction + slides.length) % slides.length;
    updateGallery();
}

function goToSlide(index) {
    const slides = document.querySelectorAll('.gallery-item');
    if (!slides.length) return;
    currentSlide = (index + slides.length) % slides.length;
    updateGallery();
    startGalleryAutoplay();
}

function updateGallery() {
    const slides = document.querySelectorAll('.gallery-item');
    const slidesTrack = document.getElementById('gallerySlides');
    const counter = document.getElementById('galleryCounter');
    const captionEl = document.getElementById('galleryCaption');
    if (!slides.length || !slidesTrack) return;

    // 预加载当前图及下一张图
    ensureSlideImageLoaded(slides[currentSlide]);
    ensureSlideImageLoaded(slides[(currentSlide + 1) % slides.length]);

    slidesTrack.style.transform = `translateX(-${currentSlide * 100}%)`;
    if (counter) {
        const cur = String(currentSlide + 1).padStart(2, '0');
        const tot = String(slides.length).padStart(2, '0');
        counter.textContent = `${cur} / ${tot}`;
    }
    if (captionEl) captionEl.textContent = slides[currentSlide].dataset.caption || '';

    document.querySelectorAll('.gallery-thumb').forEach((thumb, idx) => {
        thumb.classList.toggle('active', idx === currentSlide);
    });
}

function openLightbox(index = currentSlide) {
    const slides = document.querySelectorAll('.gallery-item');
    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const lightboxCaption = document.getElementById('lightbox-caption');
    if (!slides.length || !lightbox || !lightboxImg) return;

    currentSlide = (index + slides.length) % slides.length;
    updateGallery();

    const targetSlide = slides[currentSlide];
    const src = ensureSlideImageLoaded(targetSlide);

    lightboxImg.src = src;
    lightboxImg.alt = targetSlide.dataset.caption || `服务器场景 ${currentSlide + 1}`;
    if (lightboxCaption) {
        lightboxCaption.textContent = `${currentSlide + 1} / ${slides.length} · ${targetSlide.dataset.caption || ''}`;
    }

    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    document.body.classList.add('modal-open');
    stopGalleryAutoplay();
}

function closeLightbox() {
    const lightbox = document.getElementById('lightbox');
    if (!lightbox) return;
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
    if (!document.querySelector('.modal-backdrop')) {
        document.body.classList.remove('modal-open');
    }
    startGalleryAutoplay();
}

function changeImage(direction) {
    openLightbox(currentSlide + direction);
}

function initWordmarkMotion(prefersReducedMotion) {
    if (prefersReducedMotion) return;

    const wordmark = document.getElementById('heroTitle');
    const emblem = wordmark?.querySelector('.wordmark-emblem');
    const chars = Array.from(document.querySelectorAll('#wordmarkLetters .title-char'));
    if (!wordmark || !chars.length) return;

    const clearWave = () => {
        chars.forEach(c => c.classList.remove('is-wave-peak', 'is-wave-near'));
    };

    chars.forEach((charEl, idx) => {
        charEl.addEventListener('mouseenter', () => {
            clearWave();
            charEl.classList.add('is-wave-peak');
            if (chars[idx - 1]) chars[idx - 1].classList.add('is-wave-near');
            if (chars[idx + 1]) chars[idx + 1].classList.add('is-wave-near');
        });
    });

    wordmark.addEventListener('mouseleave', () => {
        clearWave();
        if (emblem) emblem.style.transform = '';
    });

    // 鼠标在字标上滑动时，六边形徽章轻度 3D 跟随倾角
    if (emblem) {
        wordmark.addEventListener('mousemove', (e) => {
            const rect = wordmark.getBoundingClientRect();
            const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
            const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
            emblem.style.transform = `perspective(500px) rotateY(${(nx * 14).toFixed(1)}deg) rotateX(${(-ny * 12).toFixed(1)}deg) translateY(-2px)`;
        });
    }

    // 点击字标触发一次纯白波浪扫光
    wordmark.addEventListener('click', () => {
        chars.forEach(c => {
            c.classList.remove('is-glint-once');
            void c.offsetWidth;
            c.classList.add('is-glint-once');
        });
    });
}

function initScrollReveal(prefersReducedMotion) {
    const groups = [
        { selector: '.story-column, .status-card', step: 110 },
        { selector: '.stamp-item', step: 70 },
        { selector: '.section-head', step: 0 },
        { selector: '.feature-card', step: 75 },
        { selector: '.artbook-frame, .gallery-filmstrip', step: 90 },
        { selector: '.guide-card', step: 85 }
    ];

    const targets = [];
    groups.forEach(({ selector, step }) => {
        document.querySelectorAll(selector).forEach((el, idx) => {
            el.classList.add('reveal');
            if (step > 0) {
                el.style.setProperty('--reveal-delay', `${idx * step}ms`);
            }
            targets.push(el);
        });
    });

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
        targets.forEach(el => el.classList.add('is-visible'));
        return;
    }

    const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
            }
        });
    }, { threshold: 0.12, rootMargin: '0px 0px -36px 0px' });

    targets.forEach(el => observer.observe(el));
}

// ==================== 全局键盘与初始化 ====================
document.addEventListener('keydown', (e) => {
    const lightbox = document.getElementById('lightbox');
    const isLightboxOpen = lightbox && lightbox.classList.contains('is-open');

    if (e.key === 'Escape') {
        if (isLightboxOpen) closeLightbox();
        else closeActiveModal();
    } else if (isLightboxOpen && e.key === 'ArrowLeft') {
        changeImage(-1);
    } else if (isLightboxOpen && e.key === 'ArrowRight') {
        changeImage(1);
    }
});

document.addEventListener('DOMContentLoaded', () => {
    // 顶部导航滚动吸顶态 + 顶部进度条 + Hero 轻量视差
    const siteHeader = document.getElementById('siteHeader');
    const scrollProgress = document.getElementById('scrollProgress');
    const heroMedia = document.querySelector('.hero-media');
    const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let scrollTicking = false;
    const syncScrollEffects = () => {
        const y = window.scrollY || 0;
        if (siteHeader) siteHeader.classList.toggle('is-scrolled', y > 24);

        if (scrollProgress) {
            const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
            scrollProgress.style.width = `${Math.min(100, (y / maxScroll) * 100)}%`;
        }

        if (heroMedia && !prefersReducedMotion && y < window.innerHeight * 1.2) {
            heroMedia.style.transform = `translate3d(0, ${(y * 0.2).toFixed(1)}px, 0)`;
        }
        scrollTicking = false;
    };

    syncScrollEffects();
    window.addEventListener('scroll', () => {
        if (!scrollTicking) {
            scrollTicking = true;
            requestAnimationFrame(syncScrollEffects);
        }
    }, { passive: true });

    // MSFXP 字标涟漪波浪 + 六边形 3D 磁吸微倾交互
    initWordmarkMotion(prefersReducedMotion);

    // 滚动交错显现（IntersectionObserver）
    initScrollReveal(prefersReducedMotion);

    // 动态更新页脚年份
    const yearEl = document.getElementById('copyrightYear');
    if (yearEl) {
        yearEl.textContent = String(Math.max(2026, new Date().getFullYear()));
    }

    // 灯箱背景点击关闭
    const lightbox = document.getElementById('lightbox');
    if (lightbox) {
        lightbox.addEventListener('click', (e) => {
            if (e.target === lightbox) closeLightbox();
        });
    }

    if (typeof window.initAudioControl === 'function') {
        window.initAudioControl();
    }

    initGallery();
    renderServerSelectors();
    updateHeroBadge();
    refreshAllServersStatus(false);

    if (statusTimer) clearInterval(statusTimer);
    statusTimer = setInterval(() => {
        if (document.visibilityState === 'visible') {
            refreshAllServersStatus(false);
        }
    }, SITE_CONFIG.refreshIntervalMs);

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
            refreshAllServersStatus(false);
        }
    });
});

// 暴露给 HTML 内联事件与调试使用
window.SITE_CONFIG = SITE_CONFIG;
window.showToast = showToast;
window.copyText = copyText;
window.switchServer = switchServer;
window.refreshAllServersStatus = refreshAllServersStatus;
window.copyCurrentServerAddress = copyCurrentServerAddress;
window.copyNeteaseRoomId = copyNeteaseRoomId;
window.showNeteaseGuide = showNeteaseGuide;
window.joinServer = joinServer;
window.launchMinecraft = launchMinecraft;
window.showDownloadOptions = showDownloadOptions;
window.renderDownloadPlatform = renderDownloadPlatform;
window.closeActiveModal = closeActiveModal;
window.slideGallery = slideGallery;
window.goToSlide = goToSlide;
window.openLightbox = openLightbox;
window.closeLightbox = closeLightbox;
window.changeImage = changeImage;
