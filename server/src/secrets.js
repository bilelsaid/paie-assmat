'use strict';
/* Empreintes et jetons (spec 08 : D2, D5, NFR-U1-3, NFR-U1-8). Aucun algorithme écrit à la main. */
const crypto = require('crypto');
const argon2 = require('argon2');

// NFR-U1-3 : Argon2id m = 19 456 Kio, t = 2, p = 1 ; sel aléatoire de 16 octets (128 bits) par défaut.
const ARGON = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

const hashKey = (authKey) => argon2.hash(authKey, ARGON);
const verifyKey = async (hash, authKey) => { try { return await argon2.verify(hash, authKey); } catch (e) { return false; } };
const needsRehash = (hash) => argon2.needsRehash(hash, ARGON);

// NFR-U1-8 : 256 bits aléatoires ; seule l'empreinte SHA-256 est stockée.
const randomToken = () => crypto.randomBytes(32).toString('base64url');
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');
const randomSalt = () => crypto.randomBytes(16).toString('base64url');

// Clé de connexion envoyée par l'appli : 32 octets en base64url (D2).
const AUTH_KEY = /^[A-Za-z0-9_-]{43}$/;

module.exports = { ARGON, hashKey, verifyKey, needsRehash, randomToken, sha256, randomSalt, AUTH_KEY };
