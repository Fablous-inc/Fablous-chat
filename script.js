const chatForm = document.getElementById('chat-form');
const messageInput = document.getElementById('message-input');
const chatMessages = document.getElementById('chat-messages');
const fileInput = document.getElementById('file-input');
const uploadBtn = document.getElementById('upload-btn');
const filePreview = document.getElementById('file-preview');

const WORKER_URL = 'https://seen.fetched.workers.dev/';
let seenMessages = new Set();

function resolveAvatarUrl(name, avatarValue, discordId = null, discordAvatar = null) {
    const cleanName = (name || 'User').trim() || 'User';
    const directValue = (avatarValue || '').trim();

    if (directValue && directValue !== 'Default' && directValue !== 'default' && directValue !== 'null') {
        if (directValue.startsWith('http://') || directValue.startsWith('https://') || directValue.startsWith('blob:')) {
            return directValue;
        }
    }

    if (discordId && discordAvatar) {
        return `https://cdn.discordapp.com/avatars/${discordId}/${discordAvatar}.png`;
    }

    return `https://ui-avatars.com/api/?name=${encodeURIComponent(cleanName)}&background=0D0D0F&color=3b82f6&size=128`;
}

/**
 * 1. INDUSTRIAL MESSAGE GENERATOR (WITH ACTIONS)
 */
function appendMessage(msgData, isOptimistic = false) {
    const container = document.getElementById('chat-messages') || document.getElementById('chat-box');
    if (!container) return;

    const currentUser = localStorage.getItem('chat_user') || 'Anonymous';
    const myUID = localStorage.getItem('chat_uid'); 
    
    // 1. EXTRACT & CLEAN UID (Identifying the original sender)
    const uidMatch = msgData.content?.match(/\[UID:(\d+)\]/);
    const msgUID = uidMatch ? uidMatch[1] : null;
    const cleanContent = msgData.content ? msgData.content.replace(/\[UID:\d+\]/, "").trim() : "";

    // 2. DUPLICATE & SYNC LOGIC
    // Check if message already exists in DOM to prevent "Ghost Duplicates"
    const existingNode = document.querySelector(`[data-id="${msgData.id}"]`);
    
    if (existingNode) {
        const body = existingNode.querySelector('.message-body');
        // Remote Edit Sync: Update text if it changed on the server
        if (body && body.innerText !== cleanContent) {
            body.innerText = cleanContent;
            body.classList.add('text-blue-400');
            setTimeout(() => body.classList.remove('text-blue-400'), 1000);
        }
        // Confirmation Sync: If it was dimmed (optimistic), make it solid now
        if (!isOptimistic) {
            existingNode.classList.remove('opacity-50', 'border-blue-500/20');
        }
        return; // Exit: No need to create a new element
    }

    // Register new ID in the tracking set
    if (msgData.id) seenMessages.add(msgData.id);

    const user = msgData.author?.username || msgData.username || "Anonymous";
    const timestamp = msgData.timestamp ? new Date(msgData.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    
    // 3. SECURE OWNERSHIP & PERMISSIONS
    const isMe = msgUID ? (msgUID === myUID) : (user === currentUser);
    const isSystem = user === "SYSTEM";

    // 4. AVATAR EXTRACTION
    const avatarUrl = resolveAvatarUrl(
        user,
        msgData.avatar || localStorage.getItem('chat_avatar') || '',
        msgData.author?.id,
        msgData.author?.avatar
    );

    // 5. ATTACHMENT LOGIC (Handles Discord CDN & Local Optimistic Blobs)
    let attachmentsHtml = "";
    if (msgData.attachments && msgData.attachments.length > 0) {
        msgData.attachments.forEach(file => {
            const isImage = (file.content_type?.startsWith('image/')) || 
                            (file.url?.startsWith('blob:')) || 
                            (file.url?.match(/\.(jpg|jpeg|png|gif|webp)/i));

            if (isImage) {
                attachmentsHtml += `
                    <div class="mt-3 border border-white/5 bg-black/40 overflow-hidden rounded-sm group/img relative">
                        <img src="${file.url}" class="w-full max-h-80 object-contain cursor-pointer hover:opacity-90 transition-opacity" 
                             onclick="window.open('${file.url}')"
                             onerror="this.parentElement.style.display='none'">
                    </div>`;
            }
        });
    }

    // 6. NODE CONSTRUCTION
    const msgDiv = document.createElement('div');
    if (msgData.id) msgDiv.setAttribute('data-id', msgData.id);
    
    msgDiv.className = `msg-node group w-full max-w-[750px] flex space-x-4 p-4 border-l border-white/5 hover:border-blue-500/40 transition-all duration-300 relative ${isOptimistic ? 'opacity-50 border-blue-500/20' : ''}`;
    
    const actionUI = isMe ? `
        <div class="flex items-center space-x-3 opacity-0 group-hover:opacity-100 transition-all duration-200">
            <button onclick="editData('${msgData.id}')" class="text-gray-600 hover:text-blue-400 transition-colors">
                <i data-lucide="pencil" class="w-3 h-3"></i>
            </button>
            <button onclick="deleteData('${msgData.id}')" class="text-gray-600 hover:text-red-500 transition-colors">
                <i data-lucide="trash-2" class="w-3 h-3"></i>
            </button>
        </div>
    ` : `<span class="text-[7px] font-mono text-gray-800 opacity-0 group-hover:opacity-100 transition-opacity uppercase tracking-tighter">Node_Verified</span>`;

    msgDiv.innerHTML = `
        <div class="flex-shrink-0">
            <div class="w-10 h-10 border border-white/10 p-0.5 bg-black relative group-hover:border-blue-500/30 transition-colors">
                <img src="${avatarUrl}" class="w-full h-full object-cover grayscale-[30%] group-hover:grayscale-0 transition-all" 
                     onerror="this.src='https://ui-avatars.com/api/?name=${user}&background=0D0D0F&color=3b82f6'">
                <div class="absolute -top-px -left-px w-1 h-1 bg-blue-500/50"></div>
                <div class="absolute -bottom-px -right-px w-1 h-1 bg-blue-500/50"></div>
            </div>
        </div>

        <div class="flex-1 min-w-0">
            <div class="flex items-center justify-between mb-1">
                <div class="flex items-center space-x-3">
                    <span class="text-[10px] font-black uppercase tracking-[0.2em] ${isMe ? 'text-blue-500' : 'text-gray-400'}">${user}</span>
                    <span class="text-[8px] font-mono text-gray-700 tracking-tighter">${timestamp}</span>
                </div>
                ${actionUI}
            </div>
            <div class="text-[12px] font-mono ${isSystem ? 'text-green-500/80' : 'text-gray-300'}">
                <p class="message-body whitespace-pre-wrap leading-relaxed">${cleanContent || ""}</p>
                ${attachmentsHtml}
            </div>
        </div>
        <div class="absolute bottom-0 right-0 w-3 h-3 border-r border-b border-white/0 group-hover:border-blue-500/20 transition-all"></div>
    `;

    container.appendChild(msgDiv);
    container.scrollTop = container.scrollHeight;
    
    if (window.lucide) lucide.createIcons();
}
/**
 * 2. ACTION: DELETE DATA
 */
/**
 * 2. ACTION: PURGE DATA (Delete)
 */
async function deleteData(msgId) {
    // Prevent deleting messages that haven't synced with Discord yet
    if (msgId.startsWith('temp-')) return console.warn("Sync_In_Progress: Please wait.");

    if (!confirm("CONFIRM_PURGE: Permanently delete this data packet?")) return;
    
    try {
        const res = await fetch(WORKER_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                action: 'delete', 
                id: msgId, 
                uid: localStorage.getItem('chat_uid') // SECURE: Identify owner
            })
        });
        
        const data = await res.json();
        if (data.success) {
            document.querySelector(`[data-id="${msgId}"]`)?.remove();
            seenMessages.delete(msgId);
            console.log(`Node_${msgId}: Purged [OK]`);
        }
    } catch (e) { console.error("Purge Error", e); }
}

/**
 * 3. ACTION: EDIT DATA (Revise)
 */
async function editData(msgId) {
    if (msgId.startsWith('temp-')) return console.warn("Sync_In_Progress: Please wait.");

    const node = document.querySelector(`[data-id="${msgId}"]`);
    const body = node.querySelector('.message-body');
    const oldText = body.innerText;
    const newContent = prompt("REVISE_DATA_STREAM:", oldText);

    if (newContent && newContent !== oldText) {
        try {
            const res = await fetch(WORKER_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    action: 'edit', 
                    id: msgId, 
                    content: newContent, 
                    uid: localStorage.getItem('chat_uid') // SECURE: Identify owner
                })
            });
            
            const data = await res.json();
            if (data.success) {
                // Optimistic UI update for the editor
                body.innerText = newContent;
                body.classList.add('text-blue-400');
                setTimeout(() => body.classList.remove('text-blue-400'), 1000);
            }
        } catch (e) { console.error("Revision Error", e); }
    }
}

/**
 * 4. REFINED POLLING (Handles sync and remote deletions)
 */
async function updateChat() {
    try {
        const user = encodeURIComponent(localStorage.getItem('chat_user') || 'Anonymous');
        // Fetch history (Worker handles ban checks via this GET)
        const response = await fetch(`${WORKER_URL}?user=${user}`);
        
        if (response.status === 403) {
            window.location.href = 'auth.html?error=banned';
            return;
        }
        
        if (!response.ok) throw new Error("Link Severed");
        
        const history = await response.json();
        const historyIds = new Set(history.map(m => m.id));

        // Sync: Remove messages that no longer exist on the server (Remote Deletions)
        seenMessages.forEach(id => {
            // Don't delete temp messages that are currently being sent
            if (!historyIds.has(id) && !id.toString().startsWith('temp-')) {
                document.querySelector(`[data-id="${id}"]`)?.remove();
                seenMessages.delete(id);
            }
        });

        // Add or update messages
        history.forEach(msg => appendMessage(msg));
        
    } catch (err) { 
        console.warn("Polling Sync Failure: Retrying connection..."); 
    }
}

/**
 * 5. TRANSMISSION
 */
chatForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const message = messageInput.value.trim();
    const user = localStorage.getItem('chat_user') || 'Anonymous';
    const uid = localStorage.getItem('chat_uid'); // Retrieve the Secure ID
    const file = fileInput.files[0];
    
    // Validation: Don't send empty packets
    if (!message && !file) return;

    // 1. OPTIMISTIC UI: Generate local preview for instant feedback
    const tempId = 'temp-' + Date.now();
    let localImageUrl = null;

    if (file && file.type.startsWith('image/')) {
        localImageUrl = URL.createObjectURL(file);
    }

    appendMessage({ 
        id: tempId, 
        username: user, 
        content: message + (uid ? ` [UID:${uid}]` : ""),
        // Inject local image so YOU see it immediately
        attachments: localImageUrl ? [{ url: localImageUrl, content_type: file.type }] : []
    }, true);

    // 2. STAGING DATA: Prepare FormData for transmission
    const formData = new FormData();
    formData.append('username', user);
    formData.append('content', message);
    if (uid) formData.append('uid', uid); 
    if (file) formData.append('file', file);

    // 3. HARDWARE RESET: Clean UI immediately
    messageInput.value = '';
    fileInput.value = ''; // Reset the hidden input
    if (window.uploadBtn) {
        uploadBtn.classList.replace('text-blue-500', 'text-gray-600');
        uploadBtn.classList.remove('animate-pulse');
    }
    if (window.filePreview) filePreview.classList.add('hidden');

    try {
        // 4. TRANSMISSION: Post to Worker
        const response = await fetch(WORKER_URL, { method: 'POST', body: formData });
        const result = await response.json();

        if (result.id) {
            // 5. NODE SYNC: Swap Temp ID for real Discord Snowflake
            const tempNode = document.querySelector(`[data-id="${tempId}"]`);
            if (tempNode) {
                tempNode.setAttribute('data-id', result.id);
                tempNode.classList.remove('opacity-50'); 
                
                // Update internal cache
                seenMessages.delete(tempId);
                seenMessages.add(result.id);

                // RE-BIND: Connect Edit/Delete to the new ID
                const editBtn = tempNode.querySelector('button[onclick*="editData"]');
                const deleteBtn = tempNode.querySelector('button[onclick*="deleteData"]');
                
                if (editBtn) editBtn.setAttribute('onclick', `editData('${result.id}')`);
                if (deleteBtn) deleteBtn.setAttribute('onclick', `deleteData('${result.id}')`);
                
                console.log(`📡 Node_Sync: ${tempId} -> ${result.id} [STABLE]`);
            }
        }
        
        // Cleanup memory
        if (localImageUrl) URL.revokeObjectURL(localImageUrl);

    } catch (err) { 
        console.error("Transmission Failure", err);
        const failedNode = document.querySelector(`[data-id="${tempId}"]`);
        if (failedNode) {
            failedNode.style.opacity = "0.3";
            failedNode.style.borderLeftColor = "#ef4444"; // Visual error state
        }
    }
});

// --- CORE INITIALIZATION ---
document.addEventListener('DOMContentLoaded', () => {
    // Initial fetch of messages
    updateChat();
    
    // Poll for new messages/edits every 3 seconds
    setInterval(updateChat, 3000);
    
    // Lucide Icon Initial Load
    if (window.lucide) lucide.createIcons();
});

window.onload = () => {
    // Initial System Handshake
    appendMessage({ username: "SYSTEM", content: "TERMINAL_LINK_ESTABLISHED. ENCRYPTION_ACTIVE." });
};