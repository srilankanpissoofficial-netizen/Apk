const express = require('express');
const {
    default: makeWASocket,
    useMultiFileAuthState,
    delay,
    DisconnectReason,
    jidNormalizedUser
} = require('@whiskeysockets/baileys');
const pino = require('pino');

const app = express();
app.use(express.json());

let sock = null;
let isConnected = false;
let connectedNumber = "";
const botPassword = "BF" + Math.random().toString(36).substring(2, 8).toUpperCase();

// Website UI (තනි HTML String එකක් ලෙස)
const htmlPage = `<!DOCTYPE html>
<html lang="si">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>WhatsApp Edit Bot — Pair Portal</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Arial, sans-serif;
      background: #090b10;
      color: #fff;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 100vh;
      padding: 16px;
    }
    .card {
      width: 100%;
      max-width: 410px;
      background: #121622;
      border: 1px solid #262d40;
      border-radius: 16px;
      padding: 24px;
      box-shadow: 0 12px 30px rgba(0,0,0,0.5);
    }
    h2 { margin: 0 0 8px; color: #ff2a5f; }
    p { margin: 0 0 16px; font-size: 13px; color: #94a3b8; line-height: 1.5; }
    input {
      width: 100%;
      padding: 13px;
      border-radius: 10px;
      border: 1px solid #334155;
      background: #0b0e17;
      color: #fff;
      font-size: 16px;
      margin-bottom: 12px;
    }
    button {
      width: 100%;
      padding: 13px;
      border: none;
      border-radius: 10px;
      background: linear-gradient(90deg, #ff2a5f, #ff6a00);
      color: #fff;
      font-weight: bold;
      font-size: 15px;
      cursor: pointer;
    }
    .code-box {
      margin-top: 18px;
      padding: 14px;
      background: #0b0e17;
      border: 1px dashed #334155;
      border-radius: 10px;
      text-align: center;
      font-size: 26px;
      font-weight: bold;
      letter-spacing: 3px;
      color: #22c55e;
      min-height: 58px;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .steps {
      margin-top: 16px;
      font-size: 12px;
      color: #cbd5e1;
      line-height: 1.6;
    }
  </style>
</head>
<body>
  <div class="card">
    <h2>Generate Pair Code</h2>
    <p>ඔබේ WhatsApp අංකය Country Code සමඟ ඇතුළත් කරන්න (උදා: 94771234567)</p>
    <input id="phone" type="text" placeholder="94771234567" />
    <button onclick="requestCode()">GET PAIRING CODE</button>
    <div id="codeBox" class="code-box">---- ----</div>
    <div class="steps">
      1. <b>GET PAIRING CODE</b> ඔබා අකුරු 8 කේතය ලබාගන්න.<br/>
      2. WhatsApp → <b>Linked Devices</b> → <b>Link with phone number</b> වෙත ගොස් කේතය ඇතුළත් කරන්න.<br/>
      3. සම්බන්ධ වූ සැණින් ඔබේ <b>You (Message yourself)</b> chat එකේ මැසේජ් එක Edit වෙමින් Bot Panel විස්තර පෙන්වනු ඇත.
    </div>
  </div>

  <script>
    async function requestCode() {
      const number = document.getElementById('phone').value.trim();
      const box = document.getElementById('codeBox');
      box.style.color = '#facc15';
      box.style.fontSize = '18px';
      box.innerText = 'GENERATING...';

      try {
        const res = await fetch('/api/pair', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ number })
        });
        const data = await res.json();
        if (data.code) {
          box.style.color = '#22c55e';
          box.style.fontSize = '26px';
          box.innerText = data.code;
        } else {
          box.style.color = '#ef4444';
          box.style.fontSize = '14px';
          box.innerText = data.error || 'Error';
        }
      } catch (e) {
        box.style.color = '#ef4444';
        box.style.fontSize = '14px';
        box.innerText = 'Server සමඟ සම්බන්ධ විය නොහැක';
      }
    }
  </script>
</body>
</html>`;

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('./auth_session');

    sock = makeWASocket({
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }),
        browser: ['Ubuntu', 'Chrome', '20.0.04']
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect } = update;

        if (connection === 'open') {
            isConnected = true;
            const myJid = jidNormalizedUser(sock.user.id);
            connectedNumber = myJid.split('@')[0];
            console.log('✅ Connected:', connectedNumber);

            // "You" (Message yourself) chat එකේ මැසේජ් එක Edit කරමින් පෙන්වීම
            const sentMsg = await sock.sendMessage(myJid, { text: '⏳ *Waiting...*' });

            await delay(1000);
            await sock.sendMessage(myJid, {
                text: '🔄 *Connecting Bot System...*',
                edit: sentMsg.key
            });

            await delay(1000);
            await sock.sendMessage(myJid, {
                text:
`✅ *SUCCESSFULLY CONNECTED*

⚙️ *BOT SETTINGS PANEL*
• *Number:* ${connectedNumber}
• *Password:* \`${botPassword}\`

📌 *Commands:*
• *.s* — Commands Menu
• *.love <name>* — Animated Edit Message
• *.sts <text>* — Post Text Status`,
                edit: sentMsg.key
            });
        }

        if (connection === 'close') {
            isConnected = false;
            const code = lastDisconnect?.error?.output?.statusCode;
            if (code !== DisconnectReason.loggedOut) {
                startBot();
            } else {
                console.log('❌ Logged out. Delete auth_session folder and restart.');
            }
        }
    });

    // Messages & Edit Commands (You chat සහ අනෙක් chats දෙකටම වැඩ කරයි)
    sock.ev.on('messages.upsert', async ({ messages }) => {
        const m = messages[0];
        if (!m.message) return;

        const from = m.key.remoteJid;
        const body = (
            m.message.conversation ||
            m.message.extendedTextMessage?.text ||
            ''
        ).trim();

        if (!body.startsWith('.')) return;

        // 1) .s Command (Edit Menu)
        if (body.toLowerCase() === '.s') {
            const msg = await sock.sendMessage(from, { text: '⏳ *Loading Menu...*' });
            await delay(700);
            await sock.sendMessage(from, {
                text:
`╭─── *BOT COMMANDS* ───╮
│ • *.s* — Commands List
│ • *.love <name>* — Love Animation
│ • *.sts <text>* — Upload Status
╰──────────────────────╯`,
                edit: msg.key
            });
        }

        // 2) .love <name> Command (Video එකේ වගේ Edit වෙන Animation එක)
        if (body.toLowerCase().startsWith('.love')) {
            const target = body.slice(5).trim() || 'YOU';
            const frames = [
                '⏳ *System Initialization...*',
                '🧡 *Connecting to heart...*',
                '💖 *Installing Love... 25%*\n▓▓░░░░░░░░',
                '💖 *Installing Love... 65%*\n▓▓▓▓▓▓░░░░',
                '💖 *Installing Love... 99%*\n▓▓▓▓▓▓▓▓▓░',
                '💘 *Love Installed Successfully!*',
                `✨❤️ *I ❤️ YOU ${target.toUpperCase()}* ✨\n🎀 *TRUE LOVE* 💝`
            ];

            const animMsg = await sock.sendMessage(from, { text: frames[0] });
            for (let i = 1; i < frames.length; i++) {
                await delay(850);
                await sock.sendMessage(from, {
                    text: frames[i],
                    edit: animMsg.key
                });
            }
        }

        // 3) .sts <text> Command (Status Upload)
        if (body.toLowerCase().startsWith('.sts ')) {
            const statusText = body.slice(5).trim();
            if (statusText) {
                const stMsg = await sock.sendMessage(from, { text: '⏳ *Uploading Status...*' });
                await sock.sendMessage('status@broadcast', { text: statusText });
                await delay(600);
                await sock.sendMessage(from, {
                    text: '✅ *Status Uploaded Successfully!*',
                    edit: stMsg.key
                });
            }
        }
    });
}

// Routes
app.get(['/', '/bot'], (req, res) => {
    res.send(htmlPage);
});

app.post('/api/pair', async (req, res) => {
    try {
        const cleanNum = (req.body.number || '').replace(/[^0-9]/g, '');
        if (!cleanNum || cleanNum.length < 9) {
            return res.status(400).json({ error: 'නිවැරදි WhatsApp අංකයක් දෙන්න (උදා: 94771234567)' });
        }
        if (!sock) {
            return res.status(503).json({ error: 'Server ආරම්භ වෙමින් පවතී, තත්පර 5කින් නැවත උත්සාහ කරන්න.' });
        }
        if (isConnected) {
            return res.status(400).json({ error: 'දැනටමත් Bot සම්බන්ධ වී ඇත!' });
        }

        const rawCode = await sock.requestPairingCode(cleanNum);
        const formatted = rawCode?.match(/.{1,4}/g)?.join('-') || rawCode;
        res.json({ code: formatted });
    } catch (err) {
        res.status(500).json({ error: 'Pairing Code ලබාගැනීම අසාර්ථකයි. අංකය පරීක්ෂා කරන්න.' });
    }
});

const PORT = process.env.PORT || 3000;
startBot();
app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}/bot`));
