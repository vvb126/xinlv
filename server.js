/**
 * 心宿 Heartbeat WSS Server (域名版)
 * 运行前请确保已有 SSL 证书
 */
const https = require('https');
const fs = require('fs');
const WebSocket = require('ws');

// ================= 配置区域 =================
const PORT = 21100; // WSS 服务端口
const DOMAIN = 'xl.muyan.asia'; // 【替换这里】改为你的真实域名

// 证书路径 (这是 Certbot 的默认路径，请根据实际情况调整)
// 如果你不是用 certbot，请手动修改为你的 key 和 pem 文件路径
const CERT_PATH = {
    key: `/opt/xinlv/privkey.pem`,   // 私钥
    cert: `/opt/xinlv/fullchain.pem` // 完整证书链
};

// ================= 服务初始化 =================

let server;
try {
    // 读取证书文件
    const options = {
        key: fs.readFileSync(CERT_PATH.key),
        cert: fs.readFileSync(CERT_PATH.cert)
    };

    // 创建 HTTPS 服务
    server = https.createServer(options, (req, res) => {
        // 健康检查接口
        res.writeHead(200);
        res.end(`心宿 WSS Server is running securely on ${DOMAIN}:${PORT}`);
    });

    console.log('✅ SSL 证书加载成功');
} catch (e) {
    console.error('❌ 证书加载失败！请检查路径和权限。');
    console.error(`尝试读取路径: ${CERT_PATH.key}`);
    console.error('错误详情:', e.message);
    process.exit(1);
}

// 基于 HTTPS 创建 WebSocket 服务
const wss = new WebSocket.Server({ server });

// ================= 核心业务逻辑 =================

// 存储客户端连接
// 结构: { socket: ws, metadata: { type: 'share'|'subscribe' } }
const clients = new Set();

wss.on('connection', (ws) => {
    // 初始化元数据
    ws.metadata = { type: 'idle' };
    clients.add(ws);
    
    // console.log(`🔗 新连接接入。当前在线: ${clients.size}`);

    ws.on('message', (message) => {
        try {
            const data = JSON.parse(message);

            // 1. 注册角色 (广播者 or 订阅者)
            if (data.action === 'register') {
                ws.metadata.type = data.role;
                // console.log(`👤 客户端注册为: ${data.role}`);
                return;
            }

            // 2. 处理心率数据转发
            // 只有 'share' (广播者) 发来的数据会被处理
            if (ws.metadata.type === 'share' && data.bpm) {
                broadcastToSubscribers(data);
            }

        } catch (e) {
            console.error('⚠️ 消息解析错误:', e.message);
        }
    });

    ws.on('close', () => {
        clients.delete(ws);
        // console.log(`❌ 连接断开。当前在线: ${clients.size}`);
    });

    ws.on('error', (e) => {
        console.error('WebSocket 错误:', e.message);
    });
});

/**
 * 广播函数：将数据发送给所有订阅者
 */
function broadcastToSubscribers(data) {
    clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN && client.metadata.type === 'subscribe') {
            client.send(JSON.stringify(data));
        }
    });
}

// ================= 启动监听 =================

server.listen(PORT, () => {
    console.log(`
🚀 服务已启动！
-----------------------------------
域名: https://${DOMAIN}:${PORT}
WSS : wss://${DOMAIN}:${PORT}
-----------------------------------
请确保安全组已放行 ${PORT} 端口
`);
});
