const express = require('express');
const mysql = require('mysql2');
const cors = require('cors');
const bodyParser = require('body-parser');
const multer = require('multer');
const path = require('path');

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Servir carpeta de imágenes para que sean visibles en el navegador
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Configuración de almacenamiento de imágenes
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'uploads/');
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + path.extname(file.originalname));
    }
});
const upload = multer({ storage: storage });

// Conexión a Base de Datos
const db = mysql.createConnection({
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'araline_db'
});

db.connect(err => {
    if (err) console.error('Error conectando a BD:', err);
    else console.log('✅ Conectado a MySQL correctamente');
});

// --- RUTAS API ---

// 1. Obtener todos los productos
app.get('/api/productos', (req, res) => {
    db.query('SELECT * FROM productos', (err, results) => {
        if (err) return res.status(500).send(err);
        res.json(results);
    });
});

// 2. CREAR PRODUCTO (CON TALLAS E IMAGEN) - CORREGIDO
app.post('/api/productos', upload.single('imagen'), (req, res) => {
    // 1. Recibimos TODOS los datos en una sola línea
    const { nombre, descripcion, precio, categoria, stock, tallas } = req.body;
    
    // 2. Procesamos la imagen
    const imagenUrl = req.file ? `http://localhost:3000/uploads/${req.file.filename}` : 'https://via.placeholder.com/300';
    
    // 3. Procesamos las tallas (Si está vacío, ponemos "Única")
    const tallasFinal = tallas || "Única";

    // 4. Preparamos la consulta SQL (Una sola vez)
    const sql = 'INSERT INTO productos (nombre, descripcion, precio, categoria, imagen, stock, tallas) VALUES (?, ?, ?, ?, ?, ?, ?)';
    
    // 5. Ejecutamos la consulta en la Base de Datos
    db.query(sql, [nombre, descripcion, precio, categoria, imagenUrl, stock, tallasFinal], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, message: 'Producto agregado correctamente' });
    });
});

// 3. EDITAR PRODUCTO (STOCK O DATOS) - VERSIÓN MEJORADA
app.put('/api/productos/:id', upload.single('imagen'), (req, res) => {
    const { id } = req.params;
    // Recibimos todos los datos posibles
    const { nombre, precio, categoria, stock, descripcion, tallas } = req.body;
    
    // Preparamos la consulta base
    let sql = 'UPDATE productos SET nombre=?, precio=?, categoria=?, stock=?, descripcion=?, tallas=?';
    let params = [nombre, precio, categoria, stock, descripcion, tallas];

    // Lógica inteligente para la IMAGEN:
    // Solo si el admin subió una foto nueva (req.file), actualizamos la columna 'imagen'.
    // Si no subió nada, dejamos la imagen que ya tenía.
    if (req.file) {
        const imagenUrl = `http://localhost:3000/uploads/${req.file.filename}`;
        sql += ', imagen=?';
        params.push(imagenUrl);
    }

    sql += ' WHERE id=?';
    params.push(id);

    db.query(sql, params, (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, message: 'Producto actualizado correctamente' });
    });
});

// 4. Eliminar Producto
app.delete('/api/productos/:id', (req, res) => {
    const { id } = req.params;
    db.query('DELETE FROM productos WHERE id = ?', [id], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true });
    });
});

// 5. Registro de Usuarios
app.post('/api/registro', (req, res) => {
    const { nombre, email, password } = req.body;
    db.query('SELECT * FROM usuarios WHERE email = ?', [email], (err, results) => {
        if (results.length > 0) return res.json({ success: false, message: 'Correo ya registrado' });
        
        const sql = 'INSERT INTO usuarios (nombre, email, password, rol) VALUES (?, ?, ?, "cliente")';
        db.query(sql, [nombre, email, password], (err, result) => {
            if (err) return res.status(500).send(err);
            res.json({ success: true });
        });
    });
});

// 6. Login
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    db.query('SELECT * FROM usuarios WHERE email = ? AND password = ?', [email, password], (err, results) => {
        if (results.length > 0) res.json({ success: true, user: results[0] });
        else res.json({ success: false, message: 'Credenciales incorrectas' });
    });
});

// 7. Procesar Pedido (Simulación TBK)
app.post('/api/pagar', (req, res) => {
    const { email, total, direccion, items } = req.body; // Recibimos 'items' (el carrito)
    
    // Convertimos el carrito a texto para guardarlo en la BD
    const detalleStr = JSON.stringify(items);

    // 1. Insertar el pedido con el detalle
    const sqlPedido = 'INSERT INTO pedidos (usuario_email, total, direccion, estado, detalle) VALUES (?, ?, ?, "En Preparación", ?)';
    
    db.query(sqlPedido, [email, total, direccion, detalleStr], (err, result) => {
        if (err) return res.status(500).json({ success: false, message: err.message });
        
        // 2. Descontar Stock (Esto ya lo hacíamos, pero lo mantenemos)
        items.forEach(prod => {
            db.query('UPDATE productos SET stock = stock - 1 WHERE id = ?', [prod.id]);
        });

        // Respuesta simulada Webpay
        res.json({ 
            success: true, 
            tracking: 'CHK-' + Date.now(),
            message: 'Pago aprobado' 
        });
    });
});

// 8. Ver Pedidos (Admin)
app.get('/api/admin/pedidos', (req, res) => {
    db.query('SELECT * FROM pedidos ORDER BY fecha DESC', (err, results) => res.json(results));
});

// 9. CHATBOT INTEGRADO MEJORADO
app.post('/api/chatbot', (req, res) => {
    const m = req.body.mensaje.toLowerCase(); // Convertimos todo a minúscula para comparar fácil
    let r = "Lo siento, no entendí. Prueba con 'productos', 'envíos' o 'cómo comprar'.";
    
    // SALUDO
    if (m.includes('hola') || m.includes('buenos') || m.includes('buenas')) {
        r = "¡Hola! Soy el asistente virtual de Araline. ¿Buscas alguna prenda en especial?";
    }
    
    // PREGUNTAS SOBRE PRODUCTOS ESPECÍFICOS (Aquí estaba fallando)
    else if (m.includes('polera') || m.includes('jeans') || m.includes('vestido') || m.includes('hoodie') || m.includes('camisa')) {
        r = "¡Tenemos excelentes opciones en esa categoría! Revisa nuestro catálogo. Recuerda que puedes filtrar por categoría (Casual, Deportivo, Infantil) en la barra de búsqueda.";
    }

    // PREGUNTAS GENERALES SOBRE ROPA/TALLAS
    else if (m.includes('producto') || m.includes('ropa') || m.includes('talla') || m.includes('catalogo') || m.includes('stock')) {
        r = "Vendemos ropa casual, deportiva e infantil. Manejamos tallas S, M, L y XL. Haz clic en el ojo 👁️ de cada producto para ver detalles.";
    }
    
    // CATEGORÍAS
    else if (m.includes('deportiva') || m.includes('casual') || m.includes('infantil') || m.includes('niña') || m.includes('niño')) {
        r = "Sí, contamos con una colección especial para esa categoría. Usa el filtro del menú principal para ver solo esos productos.";
    }
    
    // FORMA DE COMPRA
    else if (m.includes('comprar') || m.includes('pago') || m.includes('pagar') || m.includes('tarjeta')) {
        r = "Para comprar: 1. Agrega al carrito. 2. Presiona 'Pagar'. Aceptamos Webpay y tarjetas guardadas en tu perfil.";
    }
    
    // AYUDA NAVEGACIÓN
    else if (m.includes('cuenta') || m.includes('registro') || m.includes('entrar') || m.includes('login')) {
        r = "Puedes registrarte o iniciar sesión en el botón 'Mi Cuenta' (arriba a la derecha) para ver tus pedidos y guardar tus datos.";
    }

    // ENVÍOS
    else if (m.includes('envio') || m.includes('despacho') || m.includes('llegar') || m.includes('chilexpress')) {
        r = "Realizamos envíos a todo Chile vía Chilexpress. El costo se calcula al final y puedes ver el seguimiento en 'Mis Compras'.";
    }

    res.json({ respuesta: r });
});

// 10. EDITAR PERFIL COMPLETO (Dirección detallada y Tarjeta)
app.put('/api/usuarios/:id', (req, res) => {
    const { id } = req.params;
    // Recibimos todos los campos nuevos
    const { calle, numero, depto, region, comuna, metodo_pago, tarjeta_numero, tarjeta_venc } = req.body;

    const sql = `UPDATE usuarios SET 
                 calle=?, numero=?, depto=?, region=?, comuna=?, 
                 metodo_pago=?, tarjeta_numero=?, tarjeta_venc=? 
                 WHERE id=?`;

    db.query(sql, [calle, numero, depto, region, comuna, metodo_pago, tarjeta_numero, tarjeta_venc, id], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        
        db.query('SELECT * FROM usuarios WHERE id = ?', [id], (err, users) => {
            res.json({ success: true, user: users[0], message: 'Datos guardados correctamente' });
        });
    });
});
// 11. OBTENER PEDIDOS DE UN USUARIO (Historial)
app.get('/api/pedidos/usuario/:email', (req, res) => {
    const { email } = req.params;
    // Buscamos por email y ordenamos por fecha (del más nuevo al más viejo)
    const sql = 'SELECT * FROM pedidos WHERE usuario_email = ? ORDER BY fecha DESC';
    
    db.query(sql, [email], (err, results) => {
        if (err) return res.status(500).send(err);
        res.json(results);
    });
});

// 12. ACTUALIZAR ESTADO DEL PEDIDO (Admin)
app.put('/api/admin/pedidos/:id', (req, res) => {
    const { id } = req.params;
    const { estado } = req.body; // Nuevo estado (ej: "Cancelado")

    // Lógica Inteligente:
    if (estado === 'Cancelado') {
        // 1. Primero averiguamos qué productos tenía ese pedido
        db.query('SELECT detalle FROM pedidos WHERE id = ?', [id], (err, results) => {
            if (err) console.error(err);
            
            if (results.length > 0 && results[0].detalle) {
                // Convertimos el texto guardado de vuelta a una lista de productos
                const productosComprados = JSON.parse(results[0].detalle);
                
                // 2. Devolvemos el stock uno por uno
                productosComprados.forEach(prod => {
                    db.query('UPDATE productos SET stock = stock + 1 WHERE id = ?', [prod.id]);
                });
                console.log(`Stock restaurado para pedido #${id}`);
            }
        });
    }
    // 3. Finalmente actualizamos el estado visual del pedido
    const sql = 'UPDATE pedidos SET estado = ? WHERE id = ?';
    db.query(sql, [estado, id], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, message: `Pedido actualizado a ${estado}` });
    });
});
// 13. OBTENER CATEGORÍAS (Para el Select)
app.get('/api/categorias', (req, res) => {
    db.query('SELECT * FROM categorias', (err, results) => {
        if (err) return res.status(500).send(err);
        res.json(results);
    });
});

// 14. CREAR NUEVA CATEGORÍA
app.post('/api/categorias', (req, res) => {
    const { nombre } = req.body;
    db.query('INSERT INTO categorias (nombre) VALUES (?)', [nombre], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, message: 'Categoría creada' });
    });
});
// 15. FORMULARIO DE CONTACTO (Guardar en BD)
app.post('/api/contacto', (req, res) => {
    const { nombre, email, mensaje } = req.body;
    const sql = 'INSERT INTO contactos (nombre, email, mensaje) VALUES (?, ?, ?)';
    db.query(sql, [nombre, email, mensaje], (err, result) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json({ success: true, message: 'Mensaje recibido. Te contactaremos pronto.' });
    });
});

app.listen(3000, () => console.log('🚀 Servidor corriendo en http://localhost:3000'));