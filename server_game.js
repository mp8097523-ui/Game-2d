// SERVER GAME - BUZZER & TRIVIA API V4.0 (CLOUD READY & STABLE)
const WebSocket = require('ws');
const http = require('http'); 
// Khắc phục lỗi: Lấy hàm fetch chính xác từ thư viện
const fetch_module = require('node-fetch');
const fetch = fetch_module.default; 

// KHAI BÁO BIẾN CẤU HÌNH
// Dùng cổng do Cloud cung cấp (hoặc 3000 nếu chạy local)
const PORT = process.env.PORT || 3000; 
const hostname = '0.0.0.0'; // Lắng nghe tất cả các giao diện mạng
const TRIVIA_API_URL = 'https://opentdb.com/api.php?amount=15&category=9&type=multiple'; 

// --- HÀM HỖ TRỢ ---
function decodeHtml(html) {
    return html.replace(/&amp;/g, '&')
               .replace(/&quot;/g, '"')
               .replace(/&#039;/g, "'")
               .replace(/&ldquo;/g, '"')
               .replace(/&rdquo;/g, '"')
               .replace(/&eacute;/g, 'é'); 
}
function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}


// --- WEBSOCKET SERVER (CHO BUZZER) ---
const wss = new WebSocket.Server({ noServer: true }); 
let buzzLocked = false; 

// LOGIC BUZZER
wss.on('connection', (ws, req) => {
    const ip = req.socket.remoteAddress;

    console.log(`[CONNECT] Người chơi mới: ${ip}`);
    
    ws.on('message', (message) => {
        const data = message.toString();
        if (data === 'BUZZ' && !buzzLocked) {
            buzzLocked = true;
            console.log(`[BUZZER] Người chơi ${ip} là người đầu tiên!`);
            
            wss.clients.forEach(client => {
                if (client.readyState === WebSocket.OPEN) {
                    client.send(`BUZZ_WINNER: ${ip}`);
                }
            });
            
            setTimeout(() => {
                buzzLocked = false;
                wss.clients.forEach(client => {
                    if (client.readyState === WebSocket.OPEN) {
                        client.send('BUZZ_RESET: Sẵn sàng');
                    }
                });
            }, 5000); 
        }
    });

    ws.on('close', () => {
        console.log(`[DISCONNECT] Người chơi từ IP: ${ip} đã thoát.`);
    });
});


// --- HTTP SERVER (CHO API CÂU HỎI) ---

const apiServer = http.createServer(async (req, res) => {
    if (req.url === '/questions' && req.method === 'GET') {
        
        try {
            const response = await fetch(TRIVIA_API_URL);
            const data = await response.json();
            
            const formattedQuestions = data.results.map(q => {
                const options = [...q.incorrect_answers, q.correct_answer];
                shuffleArray(options); 

                const correctIndex = options.indexOf(q.correct_answer);
                
                return {
                    question: decodeHtml(q.question),
                    options: options.map(opt => decodeHtml(opt)),
                    correctIndex: correctIndex
                };
            });

            res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
            res.end(JSON.stringify(formattedQuestions));

        } catch (error) {
            console.error('Lỗi API:', error);
            res.writeHead(500, { 'Content-Type': 'text/plain' });
            res.end('Lỗi Server: Không thể tải câu hỏi.');
        }

    } else {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Server Buzzer & API đã chạy. Truy cập /questions để lấy câu hỏi.');
    }
});

// Gắn WebSocket Server vào HTTP Server (Dùng chung cổng)
apiServer.on('upgrade', (request, socket, head) => {
    if (request.url === '/') {
        wss.handleUpgrade(request, socket, head, (ws) => {
            wss.emit('connection', ws, request);
        });
    } else {
        socket.destroy();
    }
});


// Khởi động cả hai Server (WebSockets và HTTP API)
apiServer.listen(PORT, hostname, () => {
    console.log(`Server API & Buzzer đang chạy tại http://localhost:${PORT}`);
});
