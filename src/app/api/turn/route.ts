import { NextResponse } from 'next/server';
import crypto from 'crypto';

const TURN_SECRET = process.env.TURN_STATIC_SECRET!;
const TURN_URLS = [
'turn:34.87.96.166:3478?transport=udp',
'turn:34.87.96.166:3478?transport=tcp',
];

export async function GET() {
if (!TURN_SECRET) {
return NextResponse.json({ error: 'Missing TURN secret' }, { status: 500 });
}
const ttl = 600; // 10 minutes
const expiry = Math.floor(Date.now() / 1000) + ttl;
const username = String(expiry); // could be 'userId:expiry' later
const credential = crypto.createHmac('sha1', TURN_SECRET).update(username).digest('base64');
return NextResponse.json({ username, credential, ttl, urls: TURN_URLS });
}
