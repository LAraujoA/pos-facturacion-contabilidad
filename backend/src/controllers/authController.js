import crypto from 'node:crypto';
import { getPool, sql } from '../data/database.js';
import { formatDbError } from '../services/validationService.js';

function hashPassword(plainPassword) {
  return crypto.createHash('sha256').update(String(plainPassword)).digest('hex').toUpperCase();
}

export async function loginUser(body) {
  const { email, password } = body || {};

  if (!email || !email.trim() || !password) {
    return {
      status: 400,
      data: { error: 'Por favor ingresa tu correo electrónico y contraseña.' },
    };
  }

  try {
    const pool = await getPool();
    const res = await pool
      .request()
      .input('email', sql.NVarChar, email.trim().toLowerCase())
      .query('SELECT id_usuario, nombre, email, password_hash, rol, activo FROM Usuarios WHERE LOWER(email) = @email');

    const user = res.recordset[0];
    if (!user || !user.activo) {
      return {
        status: 401,
        data: { error: 'Credenciales incorrectas o usuario desactivado.' },
      };
    }

    const inputHash = hashPassword(password);
    // Soporta tanto el hash SHA-256 como migración transparente si algún registro aún estaba plano
    const isValid = user.password_hash.toUpperCase() === inputHash || user.password_hash === password;

    if (!isValid) {
      return {
        status: 401,
        data: { error: 'Credenciales incorrectas. Verifica tu contraseña.' },
      };
    }

    // Si estaba en texto plano, actualizar automáticamente a SHA-256 en SQL Server
    if (user.password_hash === password) {
      await pool
        .request()
        .input('id', sql.Int, user.id_usuario)
        .input('hash', sql.NVarChar, inputHash)
        .query('UPDATE Usuarios SET password_hash = @hash WHERE id_usuario = @id');
    }

    return {
      status: 200,
      data: {
        user: {
          id_usuario: user.id_usuario,
          nombre: user.nombre,
          email: user.email,
          rol: user.rol,
        },
      },
    };
  } catch (err) {
    return { status: 500, data: { error: formatDbError(err) } };
  }
}

export async function getUsers() {
  try {
    const pool = await getPool();
    const res = await pool
      .request()
      .query('SELECT id_usuario, nombre, email, rol, activo FROM Usuarios ORDER BY id_usuario ASC');
    return { status: 200, data: res.recordset };
  } catch (err) {
    return { status: 500, data: { error: formatDbError(err) } };
  }
}

export async function createUser(body) {
  const { nombre, email, password, rol = 'CASHIER' } = body || {};

  if (!nombre || !nombre.trim() || !email || !email.trim() || !password || password.length < 4) {
    return {
      status: 400,
      data: { error: 'Nombre, correo válido y contraseña (mínimo 4 caracteres) son obligatorios.' },
    };
  }

  try {
    const pool = await getPool();
    const cleanEmail = email.trim().toLowerCase();

    const dup = await pool
      .request()
      .input('email', sql.NVarChar, cleanEmail)
      .query('SELECT id_usuario FROM Usuarios WHERE LOWER(email) = @email');
    if (dup.recordset[0]) {
      return { status: 400, data: { error: `El correo "${cleanEmail}" ya está registrado en el sistema.` } };
    }

    const req = pool.request();
    req.input('nombre', sql.NVarChar, nombre.trim());
    req.input('email', sql.NVarChar, cleanEmail);
    req.input('hash', sql.NVarChar, hashPassword(password));
    req.input('rol', sql.NVarChar, rol === 'ADMIN' ? 'ADMIN' : 'CASHIER');

    const ins = await req.query(`
      INSERT INTO Usuarios (nombre, email, password_hash, rol, activo)
      OUTPUT INSERTED.id_usuario, INSERTED.nombre, INSERTED.email, INSERTED.rol, INSERTED.activo
      VALUES (@nombre, @email, @hash, @rol, 1)
    `);

    return { status: 201, data: ins.recordset[0] };
  } catch (err) {
    return { status: 400, data: { error: formatDbError(err) } };
  }
}

export async function updateUserPasswordOrStatus(id, body) {
  const { password, activo } = body || {};
  try {
    const pool = await getPool();
    const userId = Number(id);

    if (password && password.trim().length >= 4) {
      await pool
        .request()
        .input('id', sql.Int, userId)
        .input('hash', sql.NVarChar, hashPassword(password.trim()))
        .query('UPDATE Usuarios SET password_hash = @hash WHERE id_usuario = @id');
    }

    if (typeof activo === 'boolean') {
      await pool
        .request()
        .input('id', sql.Int, userId)
        .input('activo', sql.Bit, activo ? 1 : 0)
        .query('UPDATE Usuarios SET activo = @activo WHERE id_usuario = @id');
    }

    return { status: 200, data: { ok: true } };
  } catch (err) {
    return { status: 400, data: { error: formatDbError(err) } };
  }
}