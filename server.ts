import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import mysql from 'mysql2/promise';
import path from 'path';
import nodemailer from 'nodemailer';
import {
  AttemptLimiter,
  createToken,
  escapeHtml,
  generateCode,
  generateTemporaryPassword,
  hashPassword,
  isHashed,
  readToken,
  verifyPassword,
} from './server/security';
import type { Role } from './src/types';

const PORT = Number(process.env.PORT || 3000);
// Solo este equipo por defecto; HOST=0.0.0.0 lo expone a la red.
const HOST = process.env.HOST || '127.0.0.1';
const CODE_TTL_MS = 1000 * 60 * 10;
const ROLES: Role[] = ['Administrador', 'Veterinario', 'Voluntario', 'Adoptante'];

const dbConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT || 3307),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
};
const dbName = process.env.DB_NAME || 'huellitas_bolivia';

const app = express();
app.use(express.json());

let pool: mysql.Pool | null = null;
let useMock = false;

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// --- Datos de demostración: se usan si MySQL no está disponible ---
let mockUsers: any[] = [
  { id: 1, username: 'admin', password: hashPassword('123'), role: 'Administrador', full_name: 'Admin Principal', email: 'admin@huellitas.com', profile_pic: 'https://ui-avatars.com/api/?name=Admin+Principal&background=f59e0b&color=fff' },
  { id: 2, username: 'vet', password: hashPassword('123'), role: 'Veterinario', full_name: 'Dr. Vet', email: 'vet@huellitas.com', profile_pic: 'https://ui-avatars.com/api/?name=Dr+Vet&background=14b8a6&color=fff' },
  { id: 3, username: 'vol', password: hashPassword('123'), role: 'Voluntario', full_name: 'Voluntario 1', email: 'vol@huellitas.com', profile_pic: 'https://ui-avatars.com/api/?name=Voluntario+1&background=8b5cf6&color=fff' },
  { id: 4, username: 'adopt', password: hashPassword('123'), role: 'Adoptante', full_name: 'Juan Perez', email: 'juan@gmail.com', profile_pic: 'https://ui-avatars.com/api/?name=Juan+Perez&background=f43f5e&color=fff' }
];
let mockPets = [
  { id: 1, name: 'Luna', species: 'Perro', breed: 'Golden Retriever', age: 2, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1552053831-71594a27632d?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Sana, vacunas al día. Muy juguetona y cariñosa.' },
  { id: 2, name: 'Milo', species: 'Gato', breed: 'Mestizo', age: 1, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Desparasitado. Le encanta dormir al sol.' },
  { id: 3, name: 'Bella', species: 'Perro', breed: 'Pug', age: 3, status: 'En Tratamiento', image_url: 'https://images.unsplash.com/photo-1517849845537-4d257902454a?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'En tratamiento por alergia en la piel. Requiere dieta especial.' },
  { id: 4, name: 'Simba', species: 'Gato', breed: 'Persa', age: 4, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1513360371669-4adf3dd7dff8?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Tranquilo y muy peludo. Necesita cepillado diario.' },
  { id: 5, name: 'Rocky', species: 'Perro', breed: 'Bulldog Francés', age: 2, status: 'Adoptado', image_url: 'https://images.unsplash.com/photo-1583337130417-3346a1be7dee?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Saludable. Adoptado por la familia Perez.' },
  { id: 6, name: 'Nala', species: 'Gato', breed: 'Siamés', age: 1, status: 'En Proceso', image_url: 'https://images.unsplash.com/photo-1513245543132-31f507417b26?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Muy vocal y activa. Esperando confirmación de adopción.' },
  { id: 7, name: 'Max', species: 'Perro', breed: 'Pastor Alemán', age: 5, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1589965716319-4a041b58fa8a?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Entrenado y obediente. Ideal para espacios grandes.' },
  { id: 8, name: 'Coco', species: 'Conejo', breed: 'Enano', age: 1, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1585110396000-c9fd4e4e325c?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Saludable. Come mucho heno.' },
  { id: 9, name: 'Kira', species: 'Perro', breed: 'Husky Siberiano', age: 2, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1605568420105-440fa10f1e54?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Mucha energía. Necesita ejercicio diario.' },
  { id: 10, name: 'Oliver', species: 'Gato', breed: 'Mestizo', age: 2, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1573865526739-10659fec78a5?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Rescatado de la calle. Un poco tímido pero amoroso.' },
  { id: 11, name: 'Toby', species: 'Perro', breed: 'Beagle', age: 3, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1537151608804-ea6f11840eb3?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Excelente olfato, muy curioso.' },
  { id: 12, name: 'Mia', species: 'Gato', breed: 'Angora', age: 2, status: 'En Tratamiento', image_url: 'https://images.unsplash.com/photo-1511044568932-338cba0ad803?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Recuperándose de una infección ocular.' },
  { id: 13, name: 'Zeus', species: 'Perro', breed: 'Doberman', age: 4, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1611003228941-98852ba62227?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Protector y leal. Requiere dueño con experiencia.' },
  { id: 14, name: 'Chloe', species: 'Gato', breed: 'Mestizo', age: 1, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1543852786-1cf6624b9987?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Muy juguetona, le encantan los ratones de juguete.' },
  { id: 15, name: 'Bruno', species: 'Perro', breed: 'Labrador', age: 6, status: 'Disponible', image_url: 'https://images.unsplash.com/photo-1599561046222-a4eb0bc882f9?auto=format&fit=crop&q=80&w=600&h=400', vet_notes: 'Perro mayor, muy tranquilo y amoroso.' }
];
let mockAdoptions: any[] = [
  { id: 1, pet_id: 5, user_id: 4, status: 'Aprobado', request_date: new Date().toISOString() },
  { id: 2, pet_id: 6, user_id: 4, status: 'Pendiente', request_date: new Date().toISOString() }
];
let mockNotifications: any[] = [
  { id: 1, title: 'Bienvenido', message: 'Gracias por unirte a Huellitas Bolivia.', date: new Date().toISOString() }
];
let mockMedicalRecords: any[] = [
  { id: 1, pet_id: 3, vet_id: 2, date: new Date().toISOString(), description: 'Revisión por alergia en la piel', treatment: 'Crema tópica y dieta especial' }
];
let mockFollowUps: any[] = [
  { id: 1, adoption_id: 1, date: new Date().toISOString(), notes: 'La familia envió fotos, el perrito se adaptó excelente.', status: 'Excelente' }
];

let nextUserId = 5;
let nextPetId = 16;
let nextAdoptionId = 3;
let nextNotifId = 2;
let nextMedId = 2;
let nextFollowId = 2;

async function initDB() {
  try {
    const connection = await mysql.createConnection(dbConfig);
    await connection.query('CREATE DATABASE IF NOT EXISTS ??', [dbName]);
    await connection.end();

    pool = mysql.createPool({ ...dbConfig, database: dbName, waitForConnections: true, connectionLimit: 10 });

    await pool.query(`CREATE TABLE IF NOT EXISTS users (id INT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(255) UNIQUE, password VARCHAR(255), role VARCHAR(50), full_name VARCHAR(255), email VARCHAR(255), profile_pic TEXT)`);
    
    // Columnas añadidas después de la primera versión del esquema
    for (const column of [
      'profile_pic TEXT',
      'email_verified TINYINT DEFAULT 1',
      'verification_code VARCHAR(10)',
      'verification_expires DATETIME',
      'reset_code VARCHAR(10)',
      'reset_expires DATETIME',
      'active TINYINT NOT NULL DEFAULT 1',
    ]) {
      try {
        await pool.query(`ALTER TABLE users ADD COLUMN ${column}`);
      } catch (e: any) {
        if (e.code !== 'ER_DUP_FIELDNAME') throw e;
      }
    }

    await pool.query(`CREATE TABLE IF NOT EXISTS pets (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255), species VARCHAR(100), breed VARCHAR(100), age INT, status VARCHAR(50), image_url TEXT, vet_notes TEXT)`);
    await pool.query(`CREATE TABLE IF NOT EXISTS adoptions (id INT AUTO_INCREMENT PRIMARY KEY, pet_id INT, user_id INT, status VARCHAR(50), request_date DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY (pet_id) REFERENCES pets(id), FOREIGN KEY (user_id) REFERENCES users(id))`);

    await pool.query(`CREATE TABLE IF NOT EXISTS notifications (id INT AUTO_INCREMENT PRIMARY KEY, title VARCHAR(255), message TEXT, date DATETIME DEFAULT CURRENT_TIMESTAMP)`);
    await pool.query(`CREATE TABLE IF NOT EXISTS medical_records (id INT AUTO_INCREMENT PRIMARY KEY, pet_id INT, vet_id INT, date DATETIME DEFAULT CURRENT_TIMESTAMP, description TEXT, treatment TEXT, FOREIGN KEY (pet_id) REFERENCES pets(id), FOREIGN KEY (vet_id) REFERENCES users(id))`);
    await pool.query(`CREATE TABLE IF NOT EXISTS adoption_followups (id INT AUTO_INCREMENT PRIMARY KEY, adoption_id INT, date DATETIME DEFAULT CURRENT_TIMESTAMP, notes TEXT, status VARCHAR(50), FOREIGN KEY (adoption_id) REFERENCES adoptions(id))`);

    const [rows] = await pool.query('SELECT COUNT(*) as count FROM users');
    if ((rows as any)[0].count === 0) {
      await pool.query('INSERT INTO users (username, password, role, full_name, email, profile_pic) VALUES ?', [mockUsers.map(u => [u.username, u.password, u.role, u.full_name, u.email, u.profile_pic])]);
      await pool.query('INSERT INTO pets (name, species, breed, age, status, image_url, vet_notes) VALUES ?', [mockPets.map(p => [p.name, p.species, p.breed, p.age, p.status, p.image_url, p.vet_notes])]);
    }
    console.log("Base de datos MySQL inicializada correctamente.");
  } catch (error) {
    console.warn('MySQL no disponible: se usarán datos de demostración en memoria.', (error as Error).message);
    useMock = true;
  }
}

// --- Utilidades ---

const publicUser = (u: any) => ({
  id: u.id,
  username: u.username,
  role: u.role,
  full_name: u.full_name,
  email: u.email,
  profile_pic: u.profile_pic,
  active: u.active !== 0 && u.active !== false,
});

const isText = (value: unknown, max = 255): value is string =>
  typeof value === 'string' && value.trim().length > 0 && value.length <= max;

async function findUser(field: 'id' | 'username', value: number | string): Promise<any | null> {
  if (useMock) return mockUsers.find(u => u[field] === value) ?? null;
  const [rows] = await pool!.query('SELECT * FROM users WHERE ?? = ?', [field, value]);
  return (rows as any[])[0] ?? null;
}

async function updateUser(id: number, changes: Record<string, unknown>): Promise<void> {
  if (useMock) {
    const user = mockUsers.find(u => u.id === id);
    if (user) Object.assign(user, changes);
    return;
  }
  await pool!.query('UPDATE users SET ? WHERE id = ?', [changes, id]);
}

async function sendCode(email: string, name: string, code: string, subject: string): Promise<void> {
  if (!process.env.EMAIL_USER || !process.env.EMAIL_PASS) {
    console.log(`[correo no configurado] ${subject} para ${email}: ${code}`);
    return;
  }
  await transporter.sendMail({
    from: process.env.EMAIL_USER,
    to: email,
    subject: `${subject} - Huellitas Bolivia`,
    html: `
      <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
        <h2 style="color:#d97706;">Huellitas Bolivia</h2>
        <p>Hola ${escapeHtml(name || '')},</p>
        <p>${subject}:</p>
        <h1 style="letter-spacing: 6px; background:#fef3c7; padding:16px; border-radius:12px; display:inline-block;">${code}</h1>
        <p>Este código expira en 10 minutos. Si no lo solicitaste, ignora este mensaje.</p>
      </div>
    `,
  });
}

const loginLimiter = new AttemptLimiter();
const codeLimiter = new AttemptLimiter();
const mailLimiter = new AttemptLimiter(3);

async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    const id = readToken(token);
    const user = id === null ? null : await findUser('id', id);
    if (!user || user.active === 0) {
      return res.status(401).json({ success: false, message: 'Inicia sesión para continuar' });
    }
    res.locals.user = user;
    next();
  } catch (e) {
    console.error('Error de autenticación:', e);
    res.status(500).json({ success: false, message: 'Error del servidor' });
  }
}

const requireRole = (...roles: Role[]) => (_req: Request, res: Response, next: NextFunction) => {
  if (roles.includes(res.locals.user.role)) return next();
  res.status(403).json({ success: false, message: 'No tienes permiso para esta acción' });
};

// --- API: rutas públicas ---

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  if (!isText(username) || !isText(password)) {
    return res.status(400).json({ success: false, message: 'Usuario y contraseña son requeridos' });
  }
  const key = `${req.ip}|${username.toLowerCase()}`;
  if (loginLimiter.isBlocked(key)) {
    return res.status(429).json({ success: false, message: 'Demasiados intentos. Espera unos minutos.' });
  }

  try {
    const user = await findUser('username', username);
    if (!user || !verifyPassword(password, user.password)) {
      loginLimiter.fail(key);
      return res.status(401).json({ success: false, message: 'Credenciales inválidas' });
    }
    loginLimiter.clear(key);

    if (user.active === 0) {
      return res.status(403).json({ success: false, message: 'Tu cuenta está desactivada' });
    }
    if (user.email_verified === 0) {
      return res.status(403).json({
        success: false,
        needsVerification: true,
        email: user.email,
        message: 'Debes verificar tu correo antes de iniciar sesión',
      });
    }
    if (!isHashed(user.password)) await updateUser(user.id, { password: hashPassword(password) });

    return res.json({ success: true, token: createToken(user.id), user: publicUser(user) });
  } catch (e) {
    console.error('Error en login:', e);
    return res.status(500).json({ success: false, message: 'Error del servidor' });
  }
});

/** Inserta un usuario y devuelve su id, o null si el nombre de usuario ya existe. */
async function insertUser(data: Record<string, unknown>): Promise<number | null> {
  if (useMock) {
    if (mockUsers.some(u => u.username === data.username)) return null;
    const id = nextUserId++;
    mockUsers.push({ id, ...data });
    return id;
  }
  try {
    const [result] = await pool!.query('INSERT INTO users SET ?', [data]);
    return (result as any).insertId;
  } catch (e: any) {
    if (e.code === 'ER_DUP_ENTRY') return null;
    throw e;
  }
}

const avatarUrl = (name: string) =>
  `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=f43f5e&color=fff`;

app.post('/api/register', async (req, res) => {
  const { full_name, email, username, password } = req.body;
  if (![full_name, email, username, password].every(v => isText(v))) {
    return res.status(400).json({ success: false, message: 'Completa todos los campos' });
  }
  if (password.length < 8) {
    return res.status(400).json({ success: false, message: 'La contraseña debe tener al menos 8 caracteres' });
  }

  try {
    const code = generateCode();
    const id = await insertUser({
      username,
      password: hashPassword(password),
      role: 'Adoptante',
      full_name,
      email,
      profile_pic: avatarUrl(full_name),
      email_verified: 0,
      verification_code: code,
      verification_expires: new Date(Date.now() + CODE_TTL_MS),
    });
    if (id === null) return res.status(400).json({ success: false, message: 'El usuario ya existe' });

    await sendCode(email, full_name, code, 'Código de verificación');
    return res.json({ success: true, needsVerification: true, email, message: 'Registro exitoso. Revisa tu correo.' });
  } catch (e) {
    console.error('Error en registro:', e);
    return res.status(500).json({ success: false, message: 'Error del servidor' });
  }
});

/** Busca la cuenta cuyo código coincide y sigue vigente. */
async function findByCode(kind: 'verification' | 'reset', email: string, code: string): Promise<any | null> {
  const now = new Date();
  const matches = (u: any) => u[`${kind}_code`] === code && new Date(u[`${kind}_expires`]) > now;
  if (useMock) return mockUsers.find(u => u.email === email && matches(u)) ?? null;
  const [rows] = await pool!.query('SELECT * FROM users WHERE email = ?', [email]);
  return (rows as any[]).find(matches) ?? null;
}

app.post('/api/verify-email', async (req, res) => {
  const { email, code } = req.body;
  if (!isText(email) || !isText(code)) {
    return res.status(400).json({ success: false, message: 'Correo y código son requeridos' });
  }
  const key = `verify|${email.toLowerCase()}`;
  if (codeLimiter.isBlocked(key)) {
    return res.status(429).json({ success: false, message: 'Demasiados intentos. Espera unos minutos.' });
  }

  try {
    const user = await findByCode('verification', email, code);
    if (!user) {
      codeLimiter.fail(key);
      return res.status(400).json({ success: false, message: 'Código incorrecto o expirado' });
    }
    codeLimiter.clear(key);
    await updateUser(user.id, { email_verified: 1, verification_code: null, verification_expires: null });
    return res.json({ success: true, message: 'Correo verificado correctamente' });
  } catch (e) {
    console.error('Error al verificar correo:', e);
    return res.status(500).json({ success: false, message: 'Error del servidor' });
  }
});

app.post('/api/forgot-password', async (req, res) => {
  const { email } = req.body;
  if (!isText(email)) return res.status(400).json({ success: false, message: 'El correo es requerido' });

  // La respuesta no revela si el correo está registrado.
  const response = { success: true, message: 'Si el correo existe, se envió un código de recuperación.' };
  const key = email.toLowerCase();
  if (mailLimiter.isBlocked(key)) return res.json(response);
  mailLimiter.fail(key);

  try {
    const users = useMock
      ? mockUsers.filter(u => u.email === email)
      : ((await pool!.query('SELECT * FROM users WHERE email = ?', [email]))[0] as any[]);
    const user = users.find(u => u.active !== 0);
    if (user) {
      const code = generateCode();
      await updateUser(user.id, { reset_code: code, reset_expires: new Date(Date.now() + CODE_TTL_MS) });
      sendCode(user.email, user.full_name, code, 'Código de recuperación').catch(e =>
        console.error('Error al enviar correo:', e)
      );
    }
    return res.json(response);
  } catch (e) {
    console.error('Error en recuperación:', e);
    return res.status(500).json({ success: false, message: 'Error del servidor' });
  }
});

app.post('/api/reset-password', async (req, res) => {
  const { email, code, password } = req.body;
  if (!isText(email) || !isText(code) || !isText(password) || password.length < 8) {
    return res.status(400).json({ success: false, message: 'La contraseña debe tener al menos 8 caracteres' });
  }
  const key = `reset|${email.toLowerCase()}`;
  if (codeLimiter.isBlocked(key)) {
    return res.status(429).json({ success: false, message: 'Demasiados intentos. Espera unos minutos.' });
  }

  try {
    const user = await findByCode('reset', email, code);
    if (!user) {
      codeLimiter.fail(key);
      return res.status(400).json({ success: false, message: 'Código incorrecto o expirado' });
    }
    codeLimiter.clear(key);
    await updateUser(user.id, {
      password: hashPassword(password),
      email_verified: 1,
      reset_code: null,
      reset_expires: null,
    });
    return res.json({ success: true, message: 'Contraseña actualizada. Ya puedes iniciar sesión.' });
  } catch (e) {
    console.error('Error al restablecer contraseña:', e);
    return res.status(500).json({ success: false, message: 'Error del servidor' });
  }
});

// --- API: a partir de aquí se requiere sesión ---

app.use('/api', requireAuth);

const admin = requireRole('Administrador');
const staff = requireRole('Administrador', 'Veterinario', 'Voluntario');
const coordinators = requireRole('Administrador', 'Voluntario');
const medical = requireRole('Administrador', 'Veterinario');

app.get('/api/me', (_req, res) => {
  res.json(publicUser(res.locals.user));
});

app.put('/api/users/:id', async (req, res) => {
  const { full_name, email, profile_pic } = req.body;
  const id = parseInt(req.params.id);
  const current = res.locals.user;
  if (!isText(full_name) || !isText(email)) {
    return res.status(400).json({ success: false, message: 'Nombre y correo son requeridos' });
  }
  try {
    const target = await findUser('id', id);
    if (!target) return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
    // El voluntariado solo edita adoptantes: cambiar el correo de otra cuenta permitiría tomar su control.
    const allowed =
      current.id === id ||
      current.role === 'Administrador' ||
      (current.role === 'Voluntario' && target.role === 'Adoptante');
    if (!allowed) return res.status(403).json({ success: false, message: 'No tienes permiso para esta acción' });

    const changes = { full_name, email, profile_pic: profile_pic ?? target.profile_pic };
    await updateUser(id, changes);
    res.json({ success: true, user: publicUser({ ...target, ...changes }) });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.get('/api/users', staff, async (_req, res) => {
  if (useMock) return res.json(mockUsers.map(publicUser));
  try {
    const [rows] = await pool!.query('SELECT * FROM users ORDER BY id DESC');
    res.json((rows as any[]).map(publicUser));
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.post('/api/users', admin, async (req, res) => {
  const { full_name, email, role } = req.body;
  if (!isText(full_name) || !isText(email) || !ROLES.includes(role)) {
    return res.status(400).json({ success: false, message: 'Nombre, correo y rol válido son requeridos' });
  }
  const base = full_name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').slice(0, 200);
  const temporaryPassword = generateTemporaryPassword();
  const data = {
    password: hashPassword(temporaryPassword), role, full_name, email,
    profile_pic: avatarUrl(full_name), email_verified: 1, active: 1,
  };
  try {
    for (let n = 1; n <= 50; n++) {
      const username = n === 1 ? base : `${base}_${n}`;
      const id = await insertUser({ ...data, username });
      if (id !== null) return res.status(201).json({ ...publicUser({ ...data, id, username }), temporaryPassword });
    }
    res.status(400).json({ success: false, message: 'El usuario ya existe' });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.get('/api/users/:id', async (req, res) => {
  const id = parseInt(req.params.id);
  if (res.locals.user.id !== id && res.locals.user.role === 'Adoptante') {
    return res.status(403).json({ success: false, message: 'No tienes permiso para esta acción' });
  }
  try {
    const user = await findUser('id', id);
    if (user) return res.json(publicUser(user));
    res.status(404).json({ success: false, message: 'Usuario no encontrado' });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

/** Impide que un administrador se bloquee a sí mismo. */
const notSelf = (req: Request, res: Response, next: NextFunction) => {
  if (parseInt(req.params.id) !== res.locals.user.id) return next();
  res.status(400).json({ success: false, message: 'No puedes hacer esto con tu propia cuenta' });
};

app.delete('/api/users/:id', admin, notSelf, async (req, res) => {
  const id = parseInt(req.params.id);
  if (useMock) {
    mockUsers = mockUsers.filter(u => u.id !== id);
    return res.json({ success: true });
  }
  try {
    await pool!.execute('DELETE FROM users WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (e: any) {
    if (e.code === 'ER_ROW_IS_REFERENCED_2') {
      return res.status(409).json({ success: false, message: 'El usuario tiene registros asociados. Desactívalo en su lugar.' });
    }
    res.status(500).json({ success: false, message: 'Error del servidor' });
  }
});

app.put('/api/users/:id/role', admin, notSelf, async (req, res) => {
  if (!ROLES.includes(req.body.role)) return res.status(400).json({ success: false, message: 'Rol inválido' });
  try {
    await updateUser(parseInt(req.params.id), { role: req.body.role });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.put('/api/users/:id/status', admin, notSelf, async (req, res) => {
  if (typeof req.body.active !== 'boolean') return res.status(400).json({ success: false, message: 'Estado inválido' });
  try {
    await updateUser(parseInt(req.params.id), { active: req.body.active ? 1 : 0 });
    res.json({ success: true });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.put('/api/users/:id/reset-password', admin, async (req, res) => {
  const id = parseInt(req.params.id);
  try {
    if (!(await findUser('id', id))) return res.status(404).json({ success: false, message: 'Usuario no encontrado' });
    const temporaryPassword = generateTemporaryPassword();
    await updateUser(id, { password: hashPassword(temporaryPassword) });
    res.json({ success: true, temporaryPassword });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.get('/api/pets', async (req, res) => {
  if (useMock) return res.json(mockPets);
  try {
    const [rows] = await pool!.query('SELECT * FROM pets ORDER BY id DESC');
    res.json(rows);
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.post('/api/pets', coordinators, async (req, res) => {
  const { name, species, breed, age, image_url } = req.body;
  const img = image_url || `https://images.unsplash.com/photo-1543466835-00a7907e9de1?auto=format&fit=crop&q=80&w=600&h=400`;
  if (useMock) {
    const newPet = { id: nextPetId++, name, species, breed, age: parseInt(age), status: 'Disponible', image_url: img, vet_notes: 'Sin notas aún.' };
    mockPets.unshift(newPet);
    return res.json({ success: true, id: newPet.id });
  }
  try {
    const [result] = await pool!.execute(
      'INSERT INTO pets (name, species, breed, age, status, image_url, vet_notes) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [name, species, breed, age, 'Disponible', img, 'Sin notas aún.']
    );
    res.json({ success: true, id: (result as any).insertId });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.put('/api/pets/:id', coordinators, async (req, res) => {
  const { name, species, breed, age, image_url } = req.body;
  const id = parseInt(req.params.id);
  if (useMock) {
    const idx = mockPets.findIndex(p => p.id === id);
    if (idx > -1) {
      mockPets[idx] = { ...mockPets[idx], name, species, breed, age: parseInt(age), image_url };
      return res.json({ success: true });
    }
    return res.status(404).json({ success: false });
  }
  try {
    await pool!.execute('UPDATE pets SET name = ?, species = ?, breed = ?, age = ?, image_url = ? WHERE id = ?', [name, species, breed, age, image_url, id]);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.put('/api/pets/:id/status', coordinators, async (req, res) => {
  const { status } = req.body;
  const id = parseInt(req.params.id);
  if (useMock) {
    const pet = mockPets.find(p => p.id === id);
    if (pet) pet.status = status;
    return res.json({ success: true });
  }
  try {
    await pool!.execute('UPDATE pets SET status = ? WHERE id = ?', [status, id]);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.put('/api/pets/:id/notes', medical, async (req, res) => {
  const { vet_notes } = req.body;
  const id = parseInt(req.params.id);
  if (useMock) {
    const pet = mockPets.find(p => p.id === id);
    if (pet) pet.vet_notes = vet_notes;
    return res.json({ success: true });
  }
  try {
    await pool!.execute('UPDATE pets SET vet_notes = ? WHERE id = ?', [vet_notes, id]);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

// Adoptions
app.get('/api/adoptions', async (_req, res) => {
  const { id: currentId, role } = res.locals.user;
  const onlyOwn = role === 'Adoptante';
  if (useMock) {
    const enriched = mockAdoptions.map(a => {
      const pet = mockPets.find(p => p.id === a.pet_id);
      const user = mockUsers.find(u => u.id === a.user_id);
      return { ...a, pet_name: pet?.name, user_name: user?.full_name, user_active: user?.active !== 0 };
    });
    return res.json(onlyOwn ? enriched.filter(a => a.user_id === currentId) : enriched);
  }
  try {
    const [rows] = await pool!.query(`
      SELECT a.*, p.name as pet_name, u.full_name as user_name, u.active as user_active 
      FROM adoptions a 
      JOIN pets p ON a.pet_id = p.id 
      JOIN users u ON a.user_id = u.id 
      ${onlyOwn ? 'WHERE a.user_id = ?' : ''}
      ORDER BY a.id DESC
    `, onlyOwn ? [currentId] : []);
    res.json(rows);
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.post('/api/adoptions', requireRole('Adoptante'), async (req, res) => {
  const pet_id = Number(req.body.pet_id);
  const user_id = res.locals.user.id;
  const unavailable = { success: false, message: 'La mascota ya no está disponible' };
  if (useMock) {
    const pet = mockPets.find(p => p.id === pet_id);
    if (pet?.status !== 'Disponible') return res.status(409).json(unavailable);
    pet.status = 'En Proceso';
    mockAdoptions.push({ id: nextAdoptionId++, pet_id, user_id, status: 'Pendiente', request_date: new Date().toISOString() });
    return res.json({ success: true });
  }
  try {
    // La condición en el UPDATE evita dos solicitudes simultáneas por la misma mascota.
    const [result] = await pool!.execute(
      "UPDATE pets SET status = 'En Proceso' WHERE id = ? AND status = 'Disponible'", [pet_id]
    );
    if ((result as any).affectedRows === 0) return res.status(409).json(unavailable);
    await pool!.execute('INSERT INTO adoptions (pet_id, user_id, status) VALUES (?, ?, ?)', [pet_id, user_id, 'Pendiente']);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.put('/api/adoptions/:id/status', admin, async (req, res) => {
  const { status } = req.body;
  const id = parseInt(req.params.id);
  if (status !== 'Aprobado' && status !== 'Rechazado') {
    return res.status(400).json({ success: false, message: 'Estado inválido' });
  }
  if (useMock) {
    const ad = mockAdoptions.find(a => a.id === id);
    if (ad) ad.status = status;
    const pet = mockPets.find(p => p.id === ad?.pet_id);
    if (pet) pet.status = status === 'Aprobado' ? 'Adoptado' : 'Disponible';
    return res.json({ success: true });
  }
  try {
    await pool!.execute('UPDATE adoptions SET status = ? WHERE id = ?', [status, id]);
    const petStatus = status === 'Aprobado' ? 'Adoptado' : 'Disponible';
    await pool!.execute('UPDATE pets SET status = ? WHERE id = (SELECT pet_id FROM adoptions WHERE id = ?)', [petStatus, id]);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.get('/api/stats', admin, async (req, res) => {
  if (useMock) {
    return res.json({
      totalPets: mockPets.length,
      adoptedPets: mockPets.filter(p => p.status === 'Adoptado').length,
      pendingAdoptions: mockAdoptions.filter(a => a.status === 'Pendiente').length,
      totalUsers: mockUsers.length,
      treatmentPets: mockPets.filter(p => p.status === 'En Tratamiento').length
    });
  }
  try {
    const [pets] = await pool!.query('SELECT COUNT(*) as c FROM pets') as any;
    const [adopted] = await pool!.query('SELECT COUNT(*) as c FROM pets WHERE status="Adoptado"') as any;
    const [pending] = await pool!.query('SELECT COUNT(*) as c FROM adoptions WHERE status="Pendiente"') as any;
    const [users] = await pool!.query('SELECT COUNT(*) as c FROM users') as any;
    const [treatment] = await pool!.query('SELECT COUNT(*) as c FROM pets WHERE status="En Tratamiento"') as any;
    res.json({
      totalPets: pets[0].c, adoptedPets: adopted[0].c, pendingAdoptions: pending[0].c, totalUsers: users[0].c, treatmentPets: treatment[0].c
    });
  } catch (e) { res.status(500).json({ success: false }); }
});

// Notifications
app.get('/api/notifications', async (req, res) => {
  if (useMock) {
    return res.json(mockNotifications.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
  }
  try {
    const [rows] = await pool!.query('SELECT * FROM notifications ORDER BY date DESC');
    res.json(rows);
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});
app.post('/api/notifications', admin, async (req, res) => {
  const { title, message } = req.body;
  if (useMock) {
    const n = { id: nextNotifId++, title, message, date: new Date().toISOString() };
    mockNotifications.push(n);
    return res.json({ success: true, notification: n });
  }
  try {
    const [result] = await pool!.execute('INSERT INTO notifications (title, message) VALUES (?, ?)', [title, message]);
    res.json({ success: true, notification: { id: (result as any).insertId, title, message, date: new Date().toISOString() } });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.delete('/api/notifications/:id', admin, async (req, res) => {
  const { id } = req.params;
  if (useMock) {
    const index = mockNotifications.findIndex(n => n.id === parseInt(id));
    if (index > -1) mockNotifications.splice(index, 1);
    return res.json({ success: true });
  }
  try {
    await pool!.execute('DELETE FROM notifications WHERE id = ?', [id]);
    res.json({ success: true });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

// Medical Records
app.get('/api/pets/:id/medical', async (req, res) => {
  const id = parseInt(req.params.id);
  if (useMock) {
    return res.json(mockMedicalRecords.filter(m => m.pet_id === id).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
  }
  try {
    const [rows] = await pool!.query('SELECT * FROM medical_records WHERE pet_id = ? ORDER BY date DESC', [id]);
    res.json(rows);
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});
app.post('/api/pets/:id/medical', medical, async (req, res) => {
  const { description, treatment } = req.body;
  const vet_id = res.locals.user.id;
  const id = parseInt(req.params.id);
  if (useMock) {
    const m = { id: nextMedId++, pet_id: id, vet_id, description, treatment, date: new Date().toISOString() };
    mockMedicalRecords.push(m);
    return res.json({ success: true, record: m });
  }
  try {
    const [result] = await pool!.execute('INSERT INTO medical_records (pet_id, vet_id, description, treatment) VALUES (?, ?, ?, ?)', [id, vet_id, description, treatment]);
    res.json({ success: true, record: { id: (result as any).insertId, pet_id: id, vet_id, description, treatment, date: new Date().toISOString() } });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

// Adoption Follow-ups
app.get('/api/adoptions/:id/followups', coordinators, async (req, res) => {
  const id = parseInt(req.params.id);
  if (useMock) {
    return res.json(mockFollowUps.filter(f => f.adoption_id === id).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()));
  }
  try {
    const [rows] = await pool!.query('SELECT * FROM adoption_followups WHERE adoption_id = ? ORDER BY date DESC', [id]);
    res.json(rows);
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});
app.post('/api/adoptions/:id/followups', coordinators, async (req, res) => {
  const { notes, status } = req.body;
  const id = parseInt(req.params.id);
  if (useMock) {
    const f = { id: nextFollowId++, adoption_id: id, notes, status, date: new Date().toISOString() };
    mockFollowUps.push(f);
    return res.json({ success: true, followup: f });
  }
  try {
    const [result] = await pool!.execute('INSERT INTO adoption_followups (adoption_id, notes, status) VALUES (?, ?, ?)', [id, notes, status]);
    res.json({ success: true, followup: { id: (result as any).insertId, adoption_id: id, notes, status, date: new Date().toISOString() } });
  } catch (e) { res.status(500).json({ success: false, message: 'Error del servidor' }); }
});

app.use('/api', (_req, res) => res.status(404).json({ success: false, message: 'Ruta no encontrada' }));

async function startServer() {
  await initDB();
  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({ server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => res.sendFile(path.join(distPath, 'index.html')));
  }
  app.listen(PORT, HOST, () => console.log(`Servidor en http://${HOST}:${PORT}`));
}

startServer();
