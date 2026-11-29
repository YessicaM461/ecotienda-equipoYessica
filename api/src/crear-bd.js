
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Obtener la ubicación actual del archivo
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Crear carpeta de datos
const carpetaDatos = path.join(__dirname, '..', 'datos');

if (!fs.existsSync(carpetaDatos)) {
    fs.mkdirSync(carpetaDatos, { recursive: true });
}

// Ruta de la base de datos
const rutaBD = path.join(carpetaDatos, 'tienda.db');

// Crear conexión
const db = new DatabaseSync(rutaBD);

// Activar claves foráneas
db.exec('PRAGMA foreign_keys = ON');

// Crear tablas
db.exec(`
    CREATE TABLE IF NOT EXISTS productos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        descripcion TEXT NOT NULL,
        precio REAL NOT NULL,
        categoria TEXT NOT NULL,
        stock INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS pedidos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre_cliente TEXT NOT NULL,
        fecha TEXT DEFAULT CURRENT_TIMESTAMP,
        total REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS detalle_pedido (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        pedido_id INTEGER NOT NULL,
        producto_id INTEGER NOT NULL,
        cantidad INTEGER NOT NULL,
        precio REAL NOT NULL,
        FOREIGN KEY (pedido_id) REFERENCES pedidos(id),
        FOREIGN KEY (producto_id) REFERENCES productos(id)
    );
`);

// Productos iniciales
const productos = [
    ['Bombillo LED 12W', 'Iluminación eficiente para el hogar.', 12000, 'Iluminacion', 50],
    ['Bombillo LED 18W', 'Mayor iluminación con bajo consumo.', 18000, 'Iluminacion', 40],
    ['Reflector LED 50W', 'Iluminación exterior de alta eficiencia.', 45000, 'Iluminacion', 20],
    ['Panel solar 100W', 'Panel para aprovechamiento de energía solar.', 280000, 'Energia solar', 10],
    ['Lámpara solar exterior', 'Lámpara con alimentación solar.', 85000, 'Energia solar', 15],
    ['Controlador solar 20A', 'Regula la carga de sistemas solares.', 95000, 'Energia solar', 12],
    ['Regleta inteligente', 'Controla el consumo de dispositivos.', 65000, 'Domotica', 25],
    ['Temporizador digital', 'Programa horarios de funcionamiento.', 55000, 'Domotica', 18]
];

// Evitar duplicados
const cantidad = db.prepare(
    'SELECT COUNT(*) AS total FROM productos'
).get();

if (cantidad.total === 0) {
    const insertar = db.prepare(`
        INSERT INTO productos
        (nombre, descripcion, precio, categoria, stock)
        VALUES (?, ?, ?, ?, ?)
    `);

    for (const producto of productos) {
        insertar.run(...producto);
    }
}

// Confirmar creación
console.log('Base de datos Voltienerg creada correctamente.');
console.log('Ubicación:', rutaBD);
console.log(
    'Productos registrados:',
    db.prepare('SELECT COUNT(*) AS total FROM productos').get().total
);

db.close();
