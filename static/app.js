const $ = id => document.getElementById(id);
let history = [], imageData = null, recorder = null, audioChunks = [], cameraStream = null, lastAnswer = '', conversationId = null;

const headers = () => {
    const h = {};
    const token = $('token').value.trim();
    if (token) h.Authorization = `Bearer ${token}`;
    if (conversationId) h['X-Conversation-ID'] = conversationId;
    return h;
};

function escapeHtml(str) {
    return str.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function formatBotText(text) {
    const safe = escapeHtml(text);
    const lines = safe.split(/\r?\n/);
    let html = '', inList = false;
    for (const raw of lines) {
        const line = raw.trim();
        const formatted = line.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
        if (/^[-*]\s+/.test(line)) {
            if (!inList) { html += '<ul>'; inList = true; }
            html += `<li>${formatted.replace(/^[-*]\s+/, '')}</li>`;
        } else {
            if (inList) { html += '</ul>'; inList = false; }
            if (line) html += `<p>${formatted}</p>`;
        }
    }
    if (inList) html += '</ul>';
    return html || `<p>${safe}</p>`;
}

function renderSources(container, sources = []) {
    if (!sources.length) return;
    const s = document.createElement('div');
    s.className = 'sources';
    sources.slice(0, 8).forEach(x => {
        if (x.type === 'pdf') {
            const chip = document.createElement('span');
            chip.className = 'source-chip';
            chip.textContent = `PDF p.${x.page}`;
            s.appendChild(chip);
        } else if (x.url) {
            const link = document.createElement('a');
            link.className = 'source-chip';
            link.href = x.url;
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            try { link.textContent = new URL(x.url).hostname.replace(/^www\./, ''); }
            catch { link.textContent = x.title || 'Web source'; }
            s.appendChild(link);
        }
    });
    container.appendChild(s);
}

function bubble(text, kind = 'bot', sources = []) {
    const hero = $('welcomeHero');
    if (hero) hero.hidden = true;

    const row = document.createElement('div');
    row.className = `msg-row ${kind === 'user' ? 'user-row' : 'bot-row'}`;

    if (kind === 'user') {
        const el = document.createElement('article');
        el.className = 'user';
        el.textContent = text;
        row.appendChild(el);
        $('messages').appendChild(row);
        $('messages').scrollTop = $('messages').scrollHeight;
        return el;
    }

    const avatar = document.createElement('div');
    avatar.className = 'bot-avatar';
    avatar.textContent = '✚';

    const el = document.createElement('article');
    el.className = 'bot';

    const content = document.createElement('div');
    content.className = 'bot-content';
    content.innerHTML = formatBotText(text);
    el.appendChild(content);

    renderSources(el, sources);

    row.appendChild(avatar);
    row.appendChild(el);
    $('messages').appendChild(row);
    $('messages').scrollTop = $('messages').scrollHeight;
    return el;
}

function addCopyAction(article, rawText) {
    const actions = document.createElement('div');
    actions.className = 'msg-actions';
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'mini-btn';
    copyBtn.textContent = 'Copy';
    copyBtn.onclick = async () => {
        try {
            await navigator.clipboard.writeText(rawText);
            copyBtn.textContent = 'Copied';
            setTimeout(() => copyBtn.textContent = 'Copy', 1500);
        } catch {}
    };
    actions.appendChild(copyBtn);
    article.appendChild(actions);
}

async function check() {
    try {
        const r = await fetch('/api/health');
        const d = await r.json();
        $('status').textContent = d.configured ? '● Online' : '⚠ Keys missing';
    } catch {
        $('status').textContent = '● Offline';
    }
}
check();

function setImage(file) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5e6) {
        alert('Use PNG/JPEG/WebP under 5MB');
        return;
    }
    const reader = new FileReader();
    reader.onload = () => {
        imageData = reader.result;
        $('thumbnail').src = imageData;
        $('preview').hidden = false;
    };
    reader.readAsDataURL(file);
}

$('image').addEventListener('change', e => setImage(e.target.files[0]));
$('remove').onclick = () => { imageData = null; $('preview').hidden = true; $('image').value = ''; };

$('newChat').onclick = () => {
    history = [];
    conversationId = null;
    lastAnswer = '';
    $('messages').querySelectorAll('.msg-row').forEach(el => el.remove());
    const hero = $('welcomeHero');
    if (hero) hero.hidden = false;
    $('remove').click();
    $('sidebar').classList.remove('open');
};

$('menuToggle').onclick = () => $('sidebar').classList.toggle('open');

$('chatForm').addEventListener('submit', async e => {
    e.preventDefault();
    const message = $('message').value.trim();
    if (!message) return;
    const prior = history.slice(-8);
    bubble(message, 'user');
    $('message').value = '';
    $('message').style.height = 'auto';
    $('send').disabled = true;
    const pending = bubble('Analyzing clinical context…');
    try {
        const r = await fetch('/api/chat', {
            method: 'POST',
            headers: { ...headers(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ message, history: prior, image_data: imageData })
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.detail || 'Request failed');
        if (d.conversation_id) conversationId = d.conversation_id;
        lastAnswer = d.answer;
        pending.innerHTML = '';
        const content = document.createElement('div');
        content.className = 'bot-content';
        content.innerHTML = formatBotText(d.answer);
        pending.appendChild(content);
        renderSources(pending, d.sources);
        addCopyAction(pending, d.answer);
        history.push({ role: 'user', content: message }, { role: 'assistant', content: d.answer });
        $('remove').click();
    } catch (err) {
        pending.querySelector('.bot-content').textContent = 'Error: ' + err.message;
    } finally {
        $('send').disabled = false;
        $('messages').scrollTop = $('messages').scrollHeight;
    }
});

$('mic').onclick = async () => {
    if (recorder && recorder.state === 'recording') {
        recorder.stop();
        $('micLabel').textContent = 'Voice';
        $('mic').classList.remove('recording');
        return;
    }
    try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = e => audioChunks.push(e.data);
        recorder.onstop = async () => {
            stream.getTracks().forEach(t => t.stop());
            const blob = new Blob(audioChunks, { type: recorder.mimeType });
            const data = new FormData();
            data.append('file', blob, 'voice.webm');
            $('mic').disabled = true;
            try {
                const r = await fetch('/api/transcribe', { method: 'POST', headers: headers(), body: data });
                const out = await r.json();
                if (!r.ok) throw Error(out.detail);
                $('message').value = out.text;
            } catch (e) {
                alert(e.message);
            } finally {
                $('mic').disabled = false;
            }
        };
        recorder.start();
        $('micLabel').textContent = 'Stop';
        $('mic').classList.add('recording');
    } catch (e) {
        alert('Microphone unavailable: ' + e.message);
    }
};

$('listen').onclick = async () => {
    if (!lastAnswer) return alert('Ask a question first');
    $('listen').disabled = true;
    try {
        const r = await fetch('/api/speak', {
            method: 'POST',
            headers: { ...headers(), 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: lastAnswer })
        });
        if (!r.ok) throw Error('Speech unavailable');
        const url = URL.createObjectURL(await r.blob());
        const audio = new Audio(url);
        audio.onended = () => URL.revokeObjectURL(url);
        await audio.play();
    } catch (e) {
        alert(e.message);
    } finally {
        $('listen').disabled = false;
    }
};

$('camera').onclick = async () => {
    try {
        cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        $('video').srcObject = cameraStream;
        $('cameraModal').hidden = false;
        $('video').hidden = false;
        $('cameraActions').hidden = false;
    } catch (e) {
        alert('Camera unavailable: ' + e.message);
    }
};

$('closeCamera').onclick = () => {
    cameraStream?.getTracks().forEach(t => t.stop());
    cameraStream = null;
    $('cameraModal').hidden = true;
    $('video').hidden = true;
    $('cameraActions').hidden = true;
};

$('snap').onclick = () => {
    const v = $('video'), c = $('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob(b => setImage(new File([b], 'camera.jpg', { type: 'image/jpeg' })), 'image/jpeg', 0.85);
    $('closeCamera').click();
};

$('message').addEventListener('input', function () {
    this.style.height = 'auto';
    this.style.height = Math.min(this.scrollHeight, 160) + 'px';
});

$('message').addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        $('chatForm').requestSubmit();
    }
});

document.querySelectorAll('.starter-card[data-prompt]').forEach(btn => {
    btn.addEventListener('click', () => {
        $('message').value = btn.dataset.prompt;
        $('message').focus();
    });
});
