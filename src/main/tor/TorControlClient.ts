import fs from 'node:fs';
import net from 'node:net';

export interface TorControlAuth {
  cookieFile?: string;
  password?: string;
}

export class TorControlClient {
  constructor(
    private readonly host: string,
    private readonly port: number,
    private readonly auth: TorControlAuth
  ) {}

  sendCommand(command: string): Promise<string> {
    return new Promise((resolve, reject) => {
      let authLine = '';
      if (this.auth.cookieFile && fs.existsSync(this.auth.cookieFile)) {
        const hex = fs.readFileSync(this.auth.cookieFile).toString('hex');
        authLine = `AUTHENTICATE ${hex}\r\n`;
      } else if (this.auth.password !== undefined && this.auth.password !== '') {
        authLine = `AUTHENTICATE "${this.auth.password.replace(/"/g, '\\"')}"\r\n`;
      } else {
        reject(new Error('Tor ControlPort authentication cookie not found'));
        return;
      }

      const socket = new net.Socket();
      let buffer = '';
      let authSent = false;
      let cmdSent = false;

      socket.setTimeout(3000);
      socket.on('timeout', () => {
        socket.destroy();
        reject(new Error('Tor ControlPort timed out'));
      });
      socket.on('error', (err) => reject(err));

      socket.connect(this.port, this.host, () => {
        authSent = true;
        socket.write(authLine);
      });

      socket.on('data', (chunk) => {
        buffer += chunk.toString('utf8');
        if (authSent && !cmdSent && buffer.includes('250 OK')) {
          buffer = '';
          cmdSent = true;
          socket.write(`${command}\r\n`);
        } else if (cmdSent && buffer.includes('\r\n')) {
          const resp = buffer.trim();
          socket.write('QUIT\r\n');
          socket.end();
          if (resp.startsWith('250')) resolve(resp);
          else reject(new Error(resp));
        } else if (buffer.startsWith('5')) {
          socket.destroy();
          reject(new Error(buffer.trim()));
        }
      });
    });
  }

  newNym(): Promise<string> {
    return this.sendCommand('SIGNAL NEWNYM');
  }
}
