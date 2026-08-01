// --- Chat Application Logic ---

document.addEventListener('DOMContentLoaded', () => {
    // In-memory conversation history state array
    // Each item schema: { role: 'user'|'model', parts: [string] }
    let conversationHistory = [];
    let serverKeyConfigured = false;
    let prunedHistoryStorage = []; // Store pruned items just for frontend rendering references

    // DOM Elements
    const chatForm = document.getElementById('chat-form');
    const messageInput = document.getElementById('message-text-input');
    const messagesList = document.getElementById('messages-list');
    const welcomeBanner = document.getElementById('welcome-message-banner');
    const typingIndicator = document.getElementById('chat-typing-indicator');
    
    // Config controls
    const apiKeyInput = document.getElementById('api-key-input');
    const apiKeyStatus = document.getElementById('api-key-status-text');
    const modelSelect = document.getElementById('model-select');
    const tempSlider = document.getElementById('temperature-slider');
    const tempVal = document.getElementById('temperature-val');
    const systemInstructionInput = document.getElementById('system-instruction-input');
    const connectionStatus = document.getElementById('connection-status');
    
    // Prune controls
    const pruneLimitInput = document.getElementById('prune-limit-input');
    const pruneLimitVal = document.getElementById('prune-limit-val');
    const btnClearHistory = document.getElementById('btn-clear-history');
    
    // Stats and Toggle Payload
    const chatStatusSummary = document.getElementById('chat-status-summary');
    const btnTogglePayload = document.getElementById('btn-toggle-payload');
    const btnCopyPayload = document.getElementById('btn-copy-payload');
    const payloadJsonDisplay = document.getElementById('payload-json-display');
    const payloadStats = document.getElementById('payload-stats');
    const appContainer = document.querySelector('.app-container');

    // Dynamic temperature label update
    tempSlider.addEventListener('input', (e) => {
        tempVal.textContent = e.target.value;
    });

    // Dynamic prune limit label update
    pruneLimitInput.addEventListener('input', (e) => {
        pruneLimitVal.textContent = e.target.value;
        renderMessages(); // Rerender to show/hide pruned states if threshold changes
    });

    // Toggle Payload sidebar visibility
    btnTogglePayload.addEventListener('click', () => {
        appContainer.classList.toggle('payload-collapsed');
    });

    // Copy Payload JSON to clipboard
    btnCopyPayload.addEventListener('click', () => {
        const jsonStr = JSON.stringify(conversationHistory, null, 2);
        navigator.clipboard.writeText(jsonStr).then(() => {
            const icon = btnCopyPayload.querySelector('i');
            icon.className = 'fa-solid fa-check';
            icon.style.color = '#10b981';
            setTimeout(() => {
                icon.className = 'fa-solid fa-copy';
                icon.style.color = '';
            }, 1500);
        }).catch(err => {
            console.error('Failed to copy payload: ', err);
        });
    });

    // Textarea auto-resize
    messageInput.addEventListener('input', () => {
        messageInput.style.height = 'auto';
        messageInput.style.height = (messageInput.scrollHeight) + 'px';
    });

    // Check server key configuration state
    async function checkServerConfig() {
        try {
            const response = await fetch('/api/config');
            if (response.ok) {
                const config = await response.json();
                serverKeyConfigured = config.serverKeyConfigured;
                if (serverKeyConfigured) {
                    apiKeyInput.placeholder = "Server key detected (optional)...";
                    apiKeyStatus.innerHTML = '<i class="fa-solid fa-circle-check" style="color: #10b981"></i> Environment Key configured on server.';
                    apiKeyStatus.style.color = '#9ea3be';
                } else {
                    apiKeyInput.placeholder = "Enter Gemini API Key...";
                    apiKeyStatus.innerHTML = '<i class="fa-solid fa-circle-exclamation" style="color: #ef4444"></i> No server API key. Provide one here.';
                    apiKeyStatus.style.color = '#ef4444';
                    connectionStatus.className = "status-indicator offline";
                    connectionStatus.innerHTML = '<span class="pulse-dot"></span> Key Required';
                }
            }
        } catch (e) {
            console.error('Error fetching server config:', e);
        }
    }

    // Helper: format message count and size of JSON payload
    function updateStats() {
        const payloadString = JSON.stringify(conversationHistory);
        const payloadBytes = new Blob([payloadString]).size;
        
        // Update header summary text
        chatStatusSummary.textContent = `Messages in memory: ${conversationHistory.length} | Memory payload: ${payloadBytes} Bytes`;
        
        // Update payload visualizer display
        payloadJsonDisplay.textContent = conversationHistory.length > 0 ? JSON.stringify(conversationHistory, null, 2) : "[]";
        
        // Update payload stats line
        const turnsCount = Math.floor(conversationHistory.length / 2);
        payloadStats.textContent = `${turnsCount} turn(s) | ${payloadBytes} total bytes`;
    }

    // Clear history session memory
    btnClearHistory.addEventListener('click', () => {
        conversationHistory = [];
        prunedHistoryStorage = [];
        messagesList.innerHTML = '';
        messagesList.appendChild(welcomeBanner);
        welcomeBanner.style.display = 'block';
        updateStats();
        messageInput.value = '';
        messageInput.style.height = 'auto';
    });

    // Dynamic message rendering with optional faded-out pruned states
    function renderMessages() {
        // Clear all except welcome banner
        const messages = messagesList.querySelectorAll('.message');
        messages.forEach(m => m.remove());

        const maxMessagesAllowed = parseInt(pruneLimitInput.value, 10);
        
        // Combine pruned items and active history items to show complete conversation thread
        // We will label the ones that are out of bounds as "pruned-state"
        const totalItemsCount = prunedHistoryStorage.length + conversationHistory.length;
        const allMessages = [...prunedHistoryStorage, ...conversationHistory];

        // Determine slice point for pruning
        let activeStartIndex = 0;
        if (totalItemsCount > maxMessagesAllowed) {
            let excess = totalItemsCount - maxMessagesAllowed;
            if (excess % 2 !== 0) excess += 1; // Prune in whole turns
            activeStartIndex = excess;
        }

        // Render each message
        allMessages.forEach((msg, idx) => {
            const isPruned = idx < activeStartIndex;
            appendMessageToUI(msg.role, msg.parts[0], isPruned);
        });

        // Hide welcome banner if we have messages
        if (allMessages.length > 0) {
            welcomeBanner.style.display = 'none';
        } else {
            welcomeBanner.style.display = 'block';
        }
    }

    // Append single message to DOM
    function appendMessageToUI(role, text, isPruned = false) {
        const messageDiv = document.createElement('div');
        messageDiv.className = `message ${role}`;
        if (isPruned) {
            messageDiv.classList.add('pruned-state');
        }

        const avatarDiv = document.createElement('div');
        avatarDiv.className = 'message-avatar';
        avatarDiv.innerHTML = role === 'user' ? '<i class="fa-solid fa-user"></i>' : '<i class="fa-solid fa-robot"></i>';

        const contentDiv = document.createElement('div');
        contentDiv.className = 'message-content';
        
        // Simple Markdown Formatting for Display (bold, code blocks, lists)
        contentDiv.innerHTML = formatMarkdown(text);

        messageDiv.appendChild(avatarDiv);
        messageDiv.appendChild(contentDiv);
        messagesList.appendChild(messageDiv);
        messagesList.scrollTop = messagesList.scrollHeight;
    }

    // Formatting utility for basic markdown rendering
    function formatMarkdown(text) {
        if (!text) return "";
        
        // Escape HTML
        let formatted = text
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");

        // Code blocks
        formatted = formatted.replace(/```([\s\S]+?)```/g, (match, p1) => {
            return `<pre><code>${p1.trim()}</code></pre>`;
        });

        // Inline code
        formatted = formatted.replace(/`([^`\n]+?)`/g, '<code>$1</code>');

        // Bold
        formatted = formatted.replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>');

        // Lists
        formatted = formatted.replace(/^\s*[-*]\s+(.+)$/gm, '<li>$1</li>');
        formatted = formatted.replace(/(<li>.*<\/li>)/gs, '<ul>$1</ul>');

        // New lines to br (excluding code blocks)
        formatted = formatted.split('\n').map(line => {
            if (line.trim().startsWith('<pre>') || line.trim().startsWith('</pre>') || line.trim().startsWith('<li>') || line.trim().startsWith('<ul>') || line.trim().startsWith('</ul>')) {
                return line;
            }
            return line + '<br>';
        }).join('\n');

        return formatted;
    }

    // Submit handler
    chatForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        const text = messageInput.value.trim();
        if (!text) return;

        // Add user query to UI and history array
        const userMsg = { role: 'user', parts: [text] };
        conversationHistory.push(userMsg);
        
        // Update stats and redraw message interface
        pruneAndStoreHistory();
        renderMessages();

        // Clear input and reset heights
        messageInput.value = '';
        messageInput.style.height = 'auto';

        // Show typing spinner
        typingIndicator.classList.remove('hidden');
        messagesList.scrollTop = messagesList.scrollHeight;

        // Fetch settings parameters
        const apiKey = apiKeyInput.value.trim();
        const activeModel = modelSelect.value;
        const temperature = parseFloat(tempSlider.value);
        const systemInstruction = systemInstructionInput.value.trim();

        try {
            const chatPayload = {
                history: conversationHistory,
                apiKey: apiKey,
                model: activeModel,
                temperature: temperature,
                systemInstruction: systemInstruction
            };

            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(chatPayload)
            });

            const data = await response.json();
            
            // Hide spinner
            typingIndicator.classList.add('hidden');

            if (response.ok && data.response) {
                // Add AI response to active history state array
                const modelMsg = { role: 'model', parts: [data.response] };
                conversationHistory.push(modelMsg);
                
                // Update and refresh view
                pruneAndStoreHistory();
                renderMessages();
                updateStats();
            } else {
                // Display server or configuration errors
                const errMsg = data.error || 'Unknown error occurred contacting backend API.';
                appendMessageToUI('model', `**Error**: ${errMsg}`);
                // Remove failed user message to prevent breaking historical flow
                conversationHistory.pop();
                updateStats();
            }
        } catch (err) {
            typingIndicator.classList.add('hidden');
            appendMessageToUI('model', `**Network Error**: Failed to communicate with server. Details: ${err.message}`);
            conversationHistory.pop();
            updateStats();
        }
    });

    // In-memory memory pruning execution
    function pruneAndStoreHistory() {
        const maxMessagesAllowed = parseInt(pruneLimitInput.value, 10);
        
        if (conversationHistory.length > maxMessagesAllowed) {
            let excess = conversationHistory.length - maxMessagesAllowed;
            // Ensure we prune whole turns (user + model exchange = 2 items)
            if (excess % 2 !== 0) excess += 1;

            // Extract the items we are pruning and store them in front-end archive
            const prunedItems = conversationHistory.slice(0, excess);
            prunedHistoryStorage = [...prunedHistoryStorage, ...prunedItems];
            
            // Update active payload to keep it within the target limits
            conversationHistory = conversationHistory.slice(excess);
        }
    }

    // Handle shift+enter for new line, enter to submit
    messageInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            chatForm.dispatchEvent(new Event('submit'));
        }
    });

    // Init configuration details
    checkServerConfig().then(() => {
        updateStats();
    });
});
