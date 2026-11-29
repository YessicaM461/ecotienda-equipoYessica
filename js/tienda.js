
// =============================================================
// VOLTIENERG - CATÁLOGO Y CARRITO DE COMPRAS
// Conexión con API Node.js + Express + SQLite
// =============================================================

// URL DE LA API
const API_URL = "https://voltienerg-api.onrender.com/api";

// CONSTANTES
const TARIFA = 950;
const DIAS_MES = 30;

// VARIABLES PRINCIPALES
let productos = [];
let carrito = [];
let categoriaActual = "todas";
let busquedaActual = "";

// =============================================================
// FORMATO DE PESOS COLOMBIANOS
// =============================================================

function pesos(valor) {
    return "$" + Number(valor).toLocaleString("es-CO");
}

// =============================================================
// NORMALIZAR TEXTO
// =============================================================

function normalizarTexto(texto) {

    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();

}

// =============================================================
// NORMALIZAR CATEGORÍAS
// =============================================================

function obtenerCategoria(categoria) {

    const valor = normalizarTexto(categoria);

    const categorias = {
        iluminacion: "iluminacion",
        "energia solar": "solar",
        solar: "solar",
        electrodomesticos: "electrodomesticos",
        domotica: "domotica"
    };

    return categorias[valor] || valor;

}

// =============================================================
// NOMBRE DE LAS CATEGORÍAS
// =============================================================

function nombreCategoria(categoria) {

    const categorias = {
        iluminacion: "Iluminación",
        electrodomesticos: "Electrodomésticos",
        solar: "Energía solar",
        domotica: "Domótica"
    };

    const categoriaNormalizada = obtenerCategoria(categoria);

    return categorias[categoriaNormalizada] || categoria;

}

// =============================================================
// PROTEGER TEXTO MOSTRADO EN HTML
// =============================================================

function escaparHTML(texto) {

    return String(texto ?? "").replace(/[&<>"']/g, caracter => {

        const caracteres = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return caracteres[caracter];

    });

}

// =============================================================
// CALCULAR AHORRO ENERGÉTICO
// =============================================================

function ahorroKwhMes(producto) {

    if (
        producto.wattsAntes == null ||
        producto.wattsDespues == null ||
        producto.horasDia == null
    ) {
        return null;
    }

    return (
        (Number(producto.wattsAntes) -
        Number(producto.wattsDespues)) *
        Number(producto.horasDia) *
        DIAS_MES / 1000
    );

}

function ahorroPesosMes(producto) {

    const kwh = ahorroKwhMes(producto);

    if (kwh === null) return null;

    return kwh * TARIFA;

}

// =============================================================
// CARGAR PRODUCTOS DESDE LA API
// =============================================================

async function cargarProductos() {

    const contenedor = document.querySelector("#productos");

    contenedor.innerHTML = "<p>Cargando productos...</p>";

    contenedor.setAttribute("aria-busy", "true");

    try {

        const respuesta = await fetch(`${API_URL}/productos`);

        if (!respuesta.ok) {
            throw new Error("Error al consultar los productos.");
        }

        const datos = await respuesta.json();

        if (!Array.isArray(datos.productos)) {
            throw new Error("La API no devolvió una lista válida.");
        }

        productos = datos.productos;

        mostrarProductos();

    } catch (error) {

        console.error("Error:", error);

        contenedor.innerHTML = `
            <p>
                No fue posible cargar los productos.
                Verifica que el servidor esté funcionando.
            </p>
        `;

    } finally {

        contenedor.setAttribute("aria-busy", "false");

    }

}

// =============================================================
// FILTRAR PRODUCTOS POR CATEGORÍA Y BÚSQUEDA
// =============================================================

function obtenerProductosFiltrados() {

    return productos.filter(producto => {

        const categoriaProducto = obtenerCategoria(producto.categoria);

        const coincideCategoria =
            categoriaActual === "todas" ||
            categoriaProducto === categoriaActual;

        const textoProducto = normalizarTexto(
            producto.nombre + " " +
            producto.descripcion + " " +
            nombreCategoria(producto.categoria)
        );

        const coincideBusqueda =
            textoProducto.includes(busquedaActual);

        return coincideCategoria && coincideBusqueda;

    });

}

// =============================================================
// MOSTRAR PRODUCTOS
// =============================================================

function mostrarProductos() {

    const contenedor = document.querySelector("#productos");

    contenedor.innerHTML = "";

    const filtrados = obtenerProductosFiltrados();

    if (filtrados.length === 0) {

        contenedor.innerHTML = `
            <p>
                No encontramos productos que coincidan con tu búsqueda.
                Intenta con otro nombre o categoría.
            </p>
        `;

        return;

    }

    filtrados.forEach(producto => {

        const cantidadEnCarrito = obtenerCantidad(producto.id);

        const stock = Number(producto.stock) || 0;

        const disponibles = Math.max(
            0,
            stock - cantidadEnCarrito
        );

        contenedor.innerHTML += `

            <article class="tarjeta">

                <span class="categoria">
                    ${escaparHTML(nombreCategoria(producto.categoria))}
                </span>

                <h3>${escaparHTML(producto.nombre)}</h3>

                <p>${escaparHTML(producto.descripcion || "")}</p>

                <p class="precio">
                    ${pesos(producto.precio)}
                </p>

                <p>
                    Disponibles: ${disponibles}
                </p>

                <button
                    type="button"
                    class="btn btn-primary btn-sm"
                    data-id="${Number(producto.id)}"
                    ${disponibles <= 0 ? "disabled" : ""}>

                    Agregar al carrito

                </button>

            </article>

        `;

    });

}

// =============================================================
// OBTENER CANTIDAD DE UN PRODUCTO EN EL CARRITO
// =============================================================

function obtenerCantidad(id) {

    const encontrado = carrito.find(item =>
        Number(item.producto.id) === Number(id)
    );

    return encontrado ? encontrado.cantidad : 0;

}

// =============================================================
// AGREGAR PRODUCTOS AL CARRITO
// =============================================================

function agregarAlCarrito(id) {

    const producto = productos.find(p =>
        Number(p.id) === Number(id)
    );

    if (!producto) return;

    const item = carrito.find(item =>
        Number(item.producto.id) === Number(id)
    );

    const cantidadActual = item ? item.cantidad : 0;

    if (cantidadActual >= Number(producto.stock)) {

        alert("No hay más unidades disponibles.");

        return;

    }

    if (item) {

        item.cantidad++;

    } else {

        carrito.push({
            producto: producto,
            cantidad: 1
        });

    }

    mostrarCarrito();

    mostrarProductos();

}

// =============================================================
// AUMENTAR CANTIDAD
// =============================================================

function aumentarCantidad(id) {

    const item = carrito.find(item =>
        Number(item.producto.id) === Number(id)
    );

    if (!item) return;

    if (item.cantidad >= Number(item.producto.stock)) {

        alert("No hay más unidades disponibles.");

        return;

    }

    item.cantidad++;

    mostrarCarrito();

    mostrarProductos();

}

// =============================================================
// DISMINUIR CANTIDAD
// =============================================================

function disminuirCantidad(id) {

    const item = carrito.find(item =>
        Number(item.producto.id) === Number(id)
    );

    if (!item) return;

    item.cantidad--;

    if (item.cantidad <= 0) {

        eliminarProducto(id);

        return;

    }

    mostrarCarrito();

    mostrarProductos();

}

// =============================================================
// ELIMINAR PRODUCTO DEL CARRITO
// =============================================================

function eliminarProducto(id) {

    carrito = carrito.filter(item =>
        Number(item.producto.id) !== Number(id)
    );

    mostrarCarrito();

    mostrarProductos();

}

// =============================================================
// MOSTRAR CARRITO
// =============================================================

function mostrarCarrito() {

    const lista = document.querySelector("#lista-carrito");

    lista.innerHTML = "";

    let total = 0;
    let cantidadTotal = 0;
    let ahorroTotal = 0;

    let ahorroDisponible = true;

    carrito.forEach(item => {

        const producto = item.producto;

        const cantidad = item.cantidad;

        const subtotal = Number(producto.precio) * cantidad;

        total += subtotal;

        cantidadTotal += cantidad;

        const ahorro = ahorroPesosMes(producto);

        if (ahorro === null) {

            ahorroDisponible = false;

        } else {

            ahorroTotal += ahorro * cantidad;

        }

        lista.innerHTML += `

            <li class="item-carrito">

                <div>

                    <strong>${escaparHTML(producto.nombre)}</strong>

                    <p>
                        Precio: ${pesos(producto.precio)}
                    </p>

                    <p>
                        Subtotal:
                        <strong>${pesos(subtotal)}</strong>
                    </p>

                    <div class="controles-cantidad">

                        <button
                            type="button"
                            data-accion="restar"
                            data-id="${Number(producto.id)}"
                            class="btn btn-outline-secondary btn-sm">
                            −
                        </button>

                        <span>${cantidad}</span>

                        <button
                            type="button"
                            data-accion="sumar"
                            data-id="${Number(producto.id)}"
                            class="btn btn-outline-secondary btn-sm"
                            ${cantidad >= Number(producto.stock) ? "disabled" : ""}>
                            +
                        </button>

                        <button
                            type="button"
                            data-accion="eliminar"
                            data-id="${Number(producto.id)}"
                            class="btn btn-outline-danger btn-sm">
                            Eliminar
                        </button>

                    </div>

                </div>

            </li>

            <hr>

        `;

    });

    document.querySelector("#total").textContent =
        "Total: " + pesos(total);

    if (carrito.length === 0) {

        document.querySelector("#ahorro").textContent =
            "El carrito está vacío.";

    } else {

        let mensaje = `Productos seleccionados: ${cantidadTotal}.`;

        if (ahorroDisponible) {

            mensaje += ` Ahorro estimado mensual: ${pesos(ahorroTotal)}.`;

        } else {

            mensaje += " Ahorro mensual pendiente de configurar.";

        }

        document.querySelector("#ahorro").textContent = mensaje;

    }

}

// =============================================================
// CONFIGURAR FILTROS
// =============================================================

document.querySelectorAll(".filtro").forEach(boton => {

    boton.addEventListener("click", () => {

        document.querySelectorAll(".filtro").forEach(otro => {

            otro.classList.remove("activo");

        });

        boton.classList.add("activo");

        categoriaActual = boton.dataset.categoria;

        mostrarProductos();

    });

});

// =============================================================
// BUSCADOR DE PRODUCTOS - EVENTO INPUT
// =============================================================

const campoBusqueda = document.querySelector("#buscar-producto");

if (campoBusqueda) {

    campoBusqueda.addEventListener("input", evento => {

        busquedaActual = normalizarTexto(evento.target.value);

        mostrarProductos();

    });

}

// =============================================================
// DETECTAR CLICS EN LOS PRODUCTOS
// =============================================================

document.querySelector("#productos").addEventListener("click", evento => {

    const boton = evento.target.closest("[data-id]");

    if (!boton) return;

    agregarAlCarrito(Number(boton.dataset.id));

});

// =============================================================
// DETECTAR CLICS EN LOS CONTROLES DEL CARRITO
// =============================================================

document.querySelector("#lista-carrito").addEventListener("click", evento => {

    const boton = evento.target.closest("[data-accion]");

    if (!boton) return;

    const id = Number(boton.dataset.id);

    const accion = boton.dataset.accion;

    if (accion === "sumar") {

        aumentarCantidad(id);

    } else if (accion === "restar") {

        disminuirCantidad(id);

    } else if (accion === "eliminar") {

        eliminarProducto(id);

    }

});

// =============================================================
// VACIAR CARRITO
// =============================================================

document.querySelector("#vaciar").addEventListener("click", () => {

    carrito = [];

    mostrarCarrito();

    mostrarProductos();

});

// =============================================================
// REGISTRAR PEDIDO EN LA BASE DE DATOS
// =============================================================

const formularioCompra = document.querySelector("#compra-form");

if (formularioCompra) {

    formularioCompra.addEventListener("submit", async evento => {

        evento.preventDefault();

        const nombreCliente = document
            .querySelector("#nombre-cliente")
            .value
            .trim();

        const mensaje = document.querySelector("#mensaje-compra");

        const boton = document.querySelector("#confirmar-compra");

        if (!nombreCliente) {

            mensaje.textContent = "Escribe el nombre del comprador.";

            mensaje.style.color = "red";

            return;

        }

        if (carrito.length === 0) {

            mensaje.textContent =
                "Agrega productos al carrito antes de comprar.";

            mensaje.style.color = "red";

            return;

        }

        const pedido = {

            nombre_cliente: nombreCliente,

            productos: carrito.map(item => ({

                id: Number(item.producto.id),

                cantidad: Number(item.cantidad)

            }))

        };

        try {

            boton.disabled = true;

            boton.textContent = "Registrando compra...";

            mensaje.textContent = "";

            const respuesta = await fetch(`${API_URL}/pedidos`, {

                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify(pedido)

            });

            const resultado = await respuesta.json();

            if (!respuesta.ok) {

                throw new Error(
                    resultado.mensaje ||
                    resultado.error ||
                    "No fue posible registrar el pedido."
                );

            }

            mensaje.textContent =
                resultado.mensaje ||
                "¡Compra registrada correctamente!";

            mensaje.style.color = "green";

            // Vaciar el carrito después de confirmar
            carrito = [];

            formularioCompra.reset();

            mostrarCarrito();

            // Consultar nuevamente el inventario
            await cargarProductos();

        } catch (error) {

            console.error("Error al registrar el pedido:", error);

            mensaje.textContent = error.message;

            mensaje.style.color = "red";

        } finally {

            boton.disabled = false;

            boton.textContent = "Confirmar compra";

        }

    });

}

// =============================================================
// INICIAR TIENDA
// =============================================================

mostrarCarrito();

cargarProductos();
