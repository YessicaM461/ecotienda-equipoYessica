
import express from "express";
import cors from "cors";
import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ==========================================
// CONFIGURACIÓN INICIAL
// ==========================================

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3001;

// ==========================================
// CONEXIÓN CON BASE DE DATOS
// ==========================================

const rutaBD = path.join(__dirname, "datos", "tienda.db");

const db = new DatabaseSync(rutaBD);

// Activar claves foráneas
db.exec("PRAGMA foreign_keys = ON");

console.log("Base de datos conectada correctamente");

// ==========================================
// MIDDLEWARES
// ==========================================

app.use(cors());
app.use(express.json());

// ==========================================
// RUTA PRINCIPAL
// ==========================================

app.get("/", (req, res) => {

    res.json({
        tienda: "Voltienerg",
        descripcion: "Energía inteligente",
        mensaje: "API funcionando correctamente"
    });

});

// ==========================================
// VERIFICAR ESTADO DE LA API
// ==========================================

app.get("/api/salud", (req, res) => {

    res.status(200).json({
        mensaje: "API de Voltienerg funcionando correctamente",
        tienda: "Voltienerg - Energía inteligente",
        estado: "Activo"
    });

});

// ==========================================
// OBTENER TODOS LOS PRODUCTOS
// ==========================================

app.get("/api/productos", (req, res) => {

    try {

        const productos = db.prepare(`
            SELECT *
            FROM productos
            ORDER BY id ASC
        `).all();

        res.status(200).json({
            total: productos.length,
            productos
        });

    } catch (error) {

        console.error("Error al obtener productos:", error);

        res.status(500).json({
            mensaje: "No fue posible obtener los productos",
            error: error.message
        });

    }

});

// ==========================================
// OBTENER PRODUCTO POR ID
// ==========================================

app.get("/api/productos/:id", (req, res) => {

    try {

        const id = Number(req.params.id);

        if (!Number.isInteger(id) || id <= 0) {

            return res.status(400).json({
                mensaje: "ID de producto inválido"
            });

        }

        const producto = db.prepare(`
            SELECT *
            FROM productos
            WHERE id = ?
        `).get(id);

        if (!producto) {

            return res.status(404).json({
                mensaje: "Producto no encontrado"
            });

        }

        res.status(200).json(producto);

    } catch (error) {

        console.error("Error al obtener producto:", error);

        res.status(500).json({
            mensaje: "Error al consultar el producto"
        });

    }

});

// ==========================================
// FILTRAR PRODUCTOS POR CATEGORÍA
// ==========================================

app.get("/api/categorias/:categoria/productos", (req, res) => {

    try {

        const categoria = req.params.categoria;

        const productos = db.prepare(`
            SELECT *
            FROM productos
            WHERE categoria = ?
            ORDER BY id ASC
        `).all(categoria);

        res.status(200).json({
            categoria,
            total: productos.length,
            productos
        });

    } catch (error) {

        console.error("Error al filtrar productos:", error);

        res.status(500).json({
            mensaje: "Error al filtrar los productos"
        });

    }

});

// ==========================================
// REGISTRAR UNA COMPRA
// ==========================================

app.post("/api/pedidos", (req, res) => {

    const { nombre_cliente, productos } = req.body;

    // Validar los datos recibidos
    if (
        typeof nombre_cliente !== "string" ||
        !nombre_cliente.trim() ||
        !Array.isArray(productos) ||
        productos.length === 0
    ) {

        return res.status(400).json({
            mensaje: "Debes ingresar el nombre del cliente y los productos."
        });

    }

    // Agrupar productos repetidos
    const cantidades = new Map();

    for (const item of productos) {

        const id = Number(item.id);
        const cantidad = Number(item.cantidad);

        if (
            !Number.isSafeInteger(id) ||
            id <= 0 ||
            !Number.isSafeInteger(cantidad) ||
            cantidad <= 0
        ) {

            return res.status(400).json({
                mensaje: "Los productos o las cantidades no son válidos."
            });

        }

        const nuevaCantidad =
            (cantidades.get(id) || 0) + cantidad;

        if (!Number.isSafeInteger(nuevaCantidad)) {

            return res.status(400).json({
                mensaje: "La cantidad solicitada es demasiado grande."
            });

        }

        cantidades.set(id, nuevaCantidad);

    }

    let transaccionIniciada = false;

    try {

        // Iniciar transacción para proteger los datos
        db.exec("BEGIN IMMEDIATE");

        transaccionIniciada = true;

        let total = 0;

        const detalle = [];

        // Consultar productos y verificar existencias
        for (const [id, cantidad] of cantidades) {

            const producto = db.prepare(`
                SELECT *
                FROM productos
                WHERE id = ?
            `).get(id);

            if (!producto) {

                const error = new Error(
                    `El producto con ID ${id} no existe.`
                );

                error.status = 404;

                throw error;

            }

            if (Number(producto.stock) < cantidad) {

                const error = new Error(
                    `Existencias insuficientes para ${producto.nombre}.`
                );

                error.status = 400;

                throw error;

            }

            // Calcular subtotal con el precio de la base de datos
            const subtotal =
                Number(producto.precio) * cantidad;

            total += subtotal;

            detalle.push({

                id: producto.id,
                nombre: producto.nombre,
                cantidad,
                precio: Number(producto.precio),
                subtotal

            });

        }

        // Registrar el pedido principal
        const resultado = db.prepare(`
            INSERT INTO pedidos
            (nombre_cliente, total)
            VALUES (?, ?)
        `).run(
            nombre_cliente.trim(),
            total
        );

        // Obtener el identificador del pedido
        const pedidoId = Number(resultado.lastInsertRowid);

        // Preparar consulta para guardar los detalles
        const insertarDetalle = db.prepare(`
            INSERT INTO detalle_pedido
            (pedido_id, producto_id, cantidad, precio)
            VALUES (?, ?, ?, ?)
        `);

        // Preparar consulta para actualizar existencias
        const actualizarStock = db.prepare(`
            UPDATE productos
            SET stock = stock - ?
            WHERE id = ? AND stock >= ?
        `);

        // Guardar productos y descontar inventario
        for (const item of detalle) {

            insertarDetalle.run(
                pedidoId,
                item.id,
                item.cantidad,
                item.precio
            );

            const actualizacion = actualizarStock.run(
                item.cantidad,
                item.id,
                item.cantidad
            );

            if (Number(actualizacion.changes) !== 1) {

                throw new Error(
                    `No fue posible actualizar el inventario de ${item.nombre}.`
                );

            }

        }

        // Confirmar todos los cambios
        db.exec("COMMIT");

        transaccionIniciada = false;

        // Responder al cliente
        res.status(201).json({

            mensaje: "Compra registrada correctamente.",

            pedido_id: pedidoId,

            nombre_cliente: nombre_cliente.trim(),

            fecha: new Date().toISOString(),

            productos: detalle,

            total: total

        });

    } catch (error) {

        // Deshacer cambios si ocurre algún error
        if (transaccionIniciada) {

            try {

                db.exec("ROLLBACK");

            } catch (errorRollback) {

                console.error(
                    "Error al deshacer la transacción:",
                    errorRollback
                );

            }

        }

        console.error("Error al registrar pedido:", error);

        res.status(error.status || 500).json({

            mensaje: error.message ||
                "No fue posible registrar la compra."

        });

    }

});

// ==========================================
// CONSULTAR TODOS LOS PEDIDOS
// ==========================================

app.get("/api/pedidos", (req, res) => {

    try {

        const pedidos = db.prepare(`
            SELECT *
            FROM pedidos
            ORDER BY id DESC
        `).all();

        res.status(200).json({

            total: pedidos.length,
            pedidos

        });

    } catch (error) {

        console.error("Error al consultar pedidos:", error);

        res.status(500).json({

            mensaje: "Error al consultar los pedidos."

        });

    }

});

// ==========================================
// INICIAR SERVIDOR
// ==========================================

app.listen(PORT, () => {

    console.log("--------------------------------------");
    console.log(" VOLTIENERG - ENERGÍA INTELIGENTE");
    console.log("--------------------------------------");
    console.log(`Servidor: http://localhost:${PORT}`);
    console.log(`Salud: http://localhost:${PORT}/api/salud`);
    console.log(`Productos: http://localhost:${PORT}/api/productos`);
    console.log(`Pedidos: http://localhost:${PORT}/api/pedidos`);
    console.log("--------------------------------------");

});
