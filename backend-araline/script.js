/**
 * ARALINE STORE - LÓGICA FRONTEND COMPLETA (FINAL v2)
 * Incluye: Cálculo de Envío por Región, Chatbot corregido y todas las funciones previas.
 */

const API_URL = 'http://localhost:3000/api';
let cart = [];
let allProducts = [];
let currentUser = null;

// 1. INICIALIZACIÓN
document.addEventListener('DOMContentLoaded', () => {
    checkSession();
    loadProducts();
    loadCategories();
    setupListeners(); 
});

// 2. GESTIÓN DE SESIÓN
function checkSession() {
    const storedUser = localStorage.getItem('araline_user');
    if (storedUser) {
        currentUser = JSON.parse(storedUser);
        updateUserUI(); 
    }
}

function updateUserUI() {
    const navBtn = document.getElementById('nav-account-btn');
    
    if (currentUser) {
        navBtn.innerHTML = `<i class="bi bi-person-check-fill"></i> ${currentUser.nombre}`;
        navBtn.setAttribute('data-bs-target', '#profileModal');
        
        // Llenar datos perfil
        const pName = document.getElementById('profile-name');
        const pEmail = document.getElementById('profile-email');
        if(pName) pName.innerText = currentUser.nombre;
        if(pEmail) pEmail.innerText = currentUser.email;
        
        if(document.getElementById('p-calle')) document.getElementById('p-calle').value = currentUser.calle || '';
        if(document.getElementById('p-numero')) document.getElementById('p-numero').value = currentUser.numero || '';
        if(document.getElementById('p-depto')) document.getElementById('p-depto').value = currentUser.depto || '';
        if(document.getElementById('p-region')) document.getElementById('p-region').value = currentUser.region || '';
        if(document.getElementById('p-comuna')) document.getElementById('p-comuna').value = currentUser.comuna || '';
        
        if(document.getElementById('p-metodo')) document.getElementById('p-metodo').value = currentUser.metodo_pago || 'Webpay';
        if(document.getElementById('p-card-num')) document.getElementById('p-card-num').value = currentUser.tarjeta_numero || '';
        if(document.getElementById('p-card-exp')) document.getElementById('p-card-exp').value = currentUser.tarjeta_venc || '';

        loadUserOrders();
    } else {
        navBtn.innerHTML = `<i class="bi bi-person-circle"></i> Mi Cuenta`;
        navBtn.setAttribute('data-bs-target', '#loginModal');
    }
}

function logout() {
    localStorage.removeItem('araline_user');
    currentUser = null;
    updateUserUI();
    const modalEl = document.getElementById('profileModal');
    if(modalEl) {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if(modal) modal.hide();
    }
    Swal.fire('Sesión Cerrada', 'Has desconectado tu cuenta', 'info');
}

// 3. PRODUCTOS
async function loadProducts() {
    try {
        const res = await fetch(`${API_URL}/productos`);
        allProducts = await res.json();
        renderProducts(allProducts);
        renderRecommendations();
    } catch (e) { console.error("Error API", e); }
}
async function loadCategories() {
    const filterSelect = document.getElementById('category-filter');
    if(!filterSelect) return; // Si no existe el filtro, no hacemos nada

    try {
        const res = await fetch(`${API_URL}/categorias`);
        const categorias = await res.json();
        
        // 1. Mantenemos la opción "Todas"
        filterSelect.innerHTML = '<option value="all" selected>Todas las categorías</option>';
        
        // 2. Agregamos las categorías de la BD
        categorias.forEach(cat => {
            // El value debe ser igual al nombre para que el filtro funcione
            // Usamos .toLowerCase() en el value para evitar errores
        filterSelect.innerHTML += `<option value="${cat.nombre.toLowerCase()}">${cat.nombre}</option>`;
        });
    } catch (e) { console.error("Error cargando categorías:", e); }
}

function renderProducts(list) {
    const container = document.getElementById('product-container');
    container.innerHTML = '';
    if (list.length === 0) {
        container.innerHTML = '<div class="col-12 text-center text-muted">No se encontraron productos.</div>';
        return;
    }
    list.forEach(p => {
        const stockHTML = p.stock < 5 ? `<span class="badge bg-danger mb-2">¡Quedan ${p.stock}!</span>` : '';
        container.innerHTML += `
            <div class="col-md-3 mb-4">
                <div class="card h-100 shadow-sm border-0">
                    <img src="${p.imagen}" class="card-img-top" alt="${p.nombre}" style="height:200px; object-fit:cover;">
                    <div class="card-body d-flex flex-column">
                        <h5 class="card-title fw-bold">${p.nombre}</h5>
                        <p class="text-muted small">${p.categoria}</p>
                        ${stockHTML}
                        <div class="mt-auto">
                            <h4 class="text-primary fw-bold">$${p.precio.toLocaleString('es-CL')}</h4>
                            <div class="d-flex gap-2 mt-2">
                                <button class="btn btn-outline-secondary w-25" onclick="openProductDetail(${p.id})" title="Ver Detalle"><i class="bi bi-eye"></i></button>
                                <button class="btn btn-dark w-75" onclick="addToCart(${p.id})"><i class="bi bi-bag-plus-fill"></i> Agregar</button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>`;
    });
}

function openProductDetail(id) {
    const p = allProducts.find(x => x.id === id);
    if (!p) return;
    renderRecommendations(p.categoria);
    document.getElementById('detail-img').src = p.imagen;
    document.getElementById('detail-name').innerText = p.nombre;
    document.getElementById('detail-cat').innerText = p.categoria;
    document.getElementById('detail-desc').innerText = p.descripcion || "Sin descripción.";
    document.getElementById('detail-price').innerText = '$' + p.precio.toLocaleString('es-CL');
    
    const selectSize = document.getElementById('detail-size');
    if (selectSize) {
        selectSize.innerHTML = ''; 
        const tallasArray = p.tallas ? p.tallas.split(',') : ['Única'];
        tallasArray.forEach(talla => selectSize.innerHTML += `<option value="${talla.trim()}">${talla.trim()}</option>`);
    }

    const btnAdd = document.getElementById('detail-btn-add');
    btnAdd.onclick = () => {
        const selectedSize = selectSize ? selectSize.value : 'Única';
        addToCart(p.id, selectedSize);
        bootstrap.Modal.getInstance(document.getElementById('productDetailModal')).hide();
    };
    new bootstrap.Modal(document.getElementById('productDetailModal')).show();
}

// 4. CARRITO
function addToCart(id, size = null) {
    const p = allProducts.find(x => x.id === id);
    let finalSize = size;
    if (!finalSize) {
        const tallas = p.tallas ? p.tallas.split(',') : ['Única'];
        finalSize = tallas[0].trim();
    }
    const inCart = cart.filter(x => x.id === id).length;
    if (inCart >= p.stock) return Swal.fire('Stock Insuficiente', '', 'warning');
    cart.push({ ...p, selectedSize: finalSize });
    updateCart();
    const Toast = Swal.mixin({ toast: true, position: 'top-end', showConfirmButton: false, timer: 1500 });
    Toast.fire({ icon: 'success', title: `Agregado (Talla ${finalSize})` });
}

function updateCart() {
    document.getElementById('cart-count').innerText = cart.length;
    const items = document.getElementById('cart-items');
    const totalEl = document.getElementById('cart-total');
    if (cart.length === 0) {
        items.innerHTML = '<p class="text-center">Vacío</p>';
        totalEl.innerText = '$0';
        return;
    }
    let html = '<ul class="list-group">';
    let total = 0;
    cart.forEach((p, i) => {
        total += p.precio;
        html += `
            <li class="list-group-item d-flex justify-content-between align-items-center">
                <div>
                    <span class="fw-bold">${p.nombre}</span> <br>
                    <span class="badge bg-secondary text-white" style="font-size:0.7em">Talla: ${p.selectedSize}</span>
                </div>
                <div>
                    <span class="me-2">$${p.precio.toLocaleString('es-CL')}</span> 
                    <button class="btn btn-sm text-danger" onclick="cart.splice(${i},1);updateCart()">x</button>
                </div>
            </li>`;
    });
    items.innerHTML = html + '</ul>';
    totalEl.innerText = '$' + total.toLocaleString('es-CL');
}

// 5. CHECKOUT Y PAGO (CON CÁLCULO DE ENVÍO)

// Helper: Calcula costo según región
function getShippingCost(region) {
    if(!region) return 4990; // Por defecto si no hay región
    const r = region.toLowerCase();
    // Si es Metropolitana o RM -> 2990, si no -> 4990
    if(r.includes('metropolitana') || r.includes('rm') || r.includes('santiago')) {
        return 2990;
    }
    return 4990;
}

const checkoutForm = document.getElementById('checkout-form');
if (checkoutForm) {
    checkoutForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if(cart.length === 0) return;
        
        // 1. Calcular Totales Finales
        const subtotal = cart.reduce((a,b)=>a+b.precio,0);
        const regionUsuario = currentUser ? currentUser.region : '';
        const costoEnvio = getShippingCost(regionUsuario);
        const totalFinal = subtotal + costoEnvio;

        const inputs = checkoutForm.querySelectorAll('input');
        const direccion = inputs[1] ? inputs[1].value : "Dirección Desconocida"; 

        Swal.fire({ title: 'Procesando TBK...', didOpen: () => Swal.showLoading() });
        
        const res = await fetch(`${API_URL}/pagar`, {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                email: currentUser ? currentUser.email : "invitado@demo.cl",
                total: totalFinal, // Enviamos el total CON envío incluido
                direccion: direccion,
                items: cart
            })
        });
        const data = await res.json();
        
        if(data.success) {
            Swal.fire('¡Éxito!', `Tracking: ${data.tracking}`, 'success');
            cart = []; updateCart(); loadProducts();
            bootstrap.Modal.getInstance(document.getElementById('checkoutModal')).hide();
            if(currentUser) loadUserOrders();
        } else {
            Swal.fire('Error', data.message, 'error');
        }
    });
}

// Evento Abrir Modal: Muestra Resumen de Costos
const checkoutModal = document.getElementById('checkoutModal');
if (checkoutModal) {
    checkoutModal.addEventListener('show.bs.modal', () => {
        // Auto-rellenado
        if (currentUser) {
            const form = document.getElementById('checkout-form');
            const inputs = form.querySelectorAll('input'); 
            if(inputs[0]) inputs[0].value = currentUser.nombre || '';
            if(inputs[2]) inputs[2].value = currentUser.email || ''; 
            if (currentUser.calle) {
                const dirCompleta = `${currentUser.calle} #${currentUser.numero} ${currentUser.depto || ''}, ${currentUser.comuna || ''}`;
                if(inputs[1]) inputs[1].value = dirCompleta;
            }
            const alertInfo = form.querySelector('.alert');
            alertInfo.className = 'alert alert-info small';
            alertInfo.innerText = 'Simulación Webpay (Sandbox)';
            if(currentUser.metodo_pago === 'OneClick' && currentUser.tarjeta_numero) {
                const last4 = currentUser.tarjeta_numero.slice(-4);
                alertInfo.className = 'alert alert-success small fw-bold';
                alertInfo.innerHTML = `<i class="bi bi-credit-card"></i> Pagando con tarjeta guardada terminada en **${last4}`;
            }
        }

        // --- CÁLCULO Y VISUALIZACIÓN DE COSTOS ---
        const subtotal = cart.reduce((a,b)=>a+b.precio,0);
        const region = currentUser ? currentUser.region : '';
        const envio = getShippingCost(region);
        const total = subtotal + envio;

        // Buscamos si ya existe el resumen, si no, lo creamos
        let summary = document.getElementById('checkout-summary');
        if (!summary) {
            summary = document.createElement('div');
            summary.id = 'checkout-summary';
            summary.className = 'alert alert-light border mt-3';
            // Insertar antes del botón de pagar
            const btn = document.querySelector('#checkout-form button[type="submit"]');
            if(btn) btn.parentNode.insertBefore(summary, btn);
        }

        // Inyectamos el HTML del resumen
        summary.innerHTML = `
            <div class="d-flex justify-content-between"><span>Subtotal Productos:</span> <span>$${subtotal.toLocaleString('es-CL')}</span></div>
            <div class="d-flex justify-content-between text-success">
                <span>Envío (${region || 'Estándar'}):</span> 
                <span>$${envio.toLocaleString('es-CL')}</span>
            </div>
            <hr class="my-2">
            <div class="d-flex justify-content-between fw-bold fs-5">
                <span>Total a Pagar:</span> 
                <span>$${total.toLocaleString('es-CL')}</span>
            </div>
        `;
    });
}

// 6. PERFIL DE USUARIO
const profileForm = document.getElementById('profile-form');
if (profileForm) {
    profileForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const datos = {
            calle: document.getElementById('p-calle').value,
            numero: document.getElementById('p-numero').value,
            depto: document.getElementById('p-depto').value,
            region: document.getElementById('p-region').value,
            comuna: document.getElementById('p-comuna').value,
            metodo_pago: document.getElementById('p-metodo').value,
            tarjeta_numero: document.getElementById('p-card-num').value,
            tarjeta_venc: document.getElementById('p-card-exp').value
        };
        try {
            const res = await fetch(`${API_URL}/usuarios/${currentUser.id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(datos)
            });
            const data = await res.json();
            if (data.success) {
                currentUser = data.user;
                localStorage.setItem('araline_user', JSON.stringify(currentUser));
                Swal.fire('Guardado', 'Tus datos están seguros.', 'success');
            } else {
                Swal.fire('Error', 'No se pudo guardar.', 'error');
            }
        } catch (error) { console.error(error); }
    });
}

// 7. HISTORIAL
async function loadUserOrders() {
    if (!currentUser) return;
    const container = document.getElementById('user-orders-list');
    if (!container) return; 
    container.innerHTML = '<div class="text-center text-white-50"><div class="spinner-border spinner-border-sm"></div> Cargando...</div>';
    try {
        const res = await fetch(`${API_URL}/pedidos/usuario/${currentUser.email}`);
        const orders = await res.json();
        container.innerHTML = ''; 
        if (orders.length === 0) {
            container.innerHTML = '<p class="text-center text-white-50 small">Aún no has realizado compras.</p>';
            return;
        }
        orders.forEach(order => {
            let badgeColor = 'bg-warning text-dark'; let icon = 'bi-box-seam';
            if (order.estado === 'Entregado') { badgeColor = 'bg-success'; icon = 'bi-check-circle-fill'; } 
            else if (order.estado === 'Enviado') { badgeColor = 'bg-primary'; icon = 'bi-truck'; } 
            else if (order.estado === 'Cancelado') { badgeColor = 'bg-danger'; icon = 'bi-x-circle'; }

            container.innerHTML += `
                <div class="p-2 border border-secondary rounded bg-dark bg-opacity-50">
                    <div class="d-flex justify-content-between align-items-center mb-1">
                        <span class="fw-bold text-white">Pedido #${order.id}</span>
                        <span class="badge ${badgeColor}"><i class="bi ${icon}"></i> ${order.estado}</span>
                    </div>
                    <div class="small text-white-50">
                        <div>📅 ${new Date(order.fecha).toLocaleDateString()}</div>
                        <div>💰 $${order.total.toLocaleString('es-CL')}</div>
                    </div>
                </div>`;
        });
    } catch (error) { container.innerHTML = '<p class="text-danger small text-center">Error cargando historial.</p>'; }
}

// 8. RECOMENDACIONES
function renderRecommendations(categoriaInteres = null) {
    const rec = document.getElementById('recommendations-container');
    if(!rec || allProducts.length < 1) return;
    let sugeridos = [];
    if (categoriaInteres) sugeridos = allProducts.filter(p => p.categoria === categoriaInteres);
    if (sugeridos.length < 3) {
        const random = [...allProducts].sort(() => 0.5 - Math.random());
        sugeridos = [...sugeridos, ...random];
    }
    const final = sugeridos.slice(0, 3);
    rec.innerHTML = final.map(p => `
        <div class="col-md-4 mb-3">
            <div class="card h-100 border-0 shadow-sm text-center p-3">
                <img src="${p.imagen}" style="height:120px; object-fit:contain" class="mx-auto d-block mb-2">
                <h6 class="fw-bold">${p.nombre}</h6>
                <p class="text-muted small">${p.categoria}</p>
                <button class="btn btn-sm btn-outline-primary rounded-pill w-50 mx-auto" onclick="openProductDetail(${p.id})">Ver <i class="bi bi-arrow-right"></i></button>
            </div>
        </div>`
    ).join('');
}

// 9. AUTH Y CONTACTO
const loginForm = document.getElementById('login-form');
if(loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const inputs = loginForm.querySelectorAll('input');
        const res = await fetch(`${API_URL}/login`, {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ email: inputs[0].value, password: inputs[1].value })
        });
        const data = await res.json();
        if(data.success) {
            currentUser = data.user;
            localStorage.setItem('araline_user', JSON.stringify(currentUser));
            updateUserUI(); 
            Swal.fire(`Bienvenido ${currentUser.nombre}`);
            bootstrap.Modal.getInstance(document.getElementById('loginModal')).hide();
        } else { Swal.fire('Error', 'Datos incorrectos', 'error'); }
    });
}
const registerForm = document.getElementById('register-form');
if(registerForm) {
    registerForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const inputs = registerForm.querySelectorAll('input');
        const res = await fetch(`${API_URL}/registro`, {
            method: 'POST', headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ nombre: inputs[0].value, email: inputs[1].value, password: inputs[2].value })
        });
        if((await res.json()).success) {
            Swal.fire('Creado', 'Inicia sesión ahora', 'success');
            document.getElementById('pills-login-tab').click(); 
            registerForm.reset();
        } else { Swal.fire('Error', 'El correo ya existe', 'error'); }
    });
}
const contactForm = document.getElementById('contact-form');
if (contactForm) {
    contactForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const datos = { nombre: document.getElementById('contact-name').value, email: document.getElementById('contact-email').value, mensaje: document.getElementById('contact-msg').value };
        try {
            const res = await fetch(`${API_URL}/contacto`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) });
            const data = await res.json();
            if(data.success) { Swal.fire('¡Enviado!', 'Hemos recibido tu mensaje.', 'success'); contactForm.reset(); }
        } catch (error) { console.error(error); }
    });
}

// 10. LISTENERS
function setupListeners() {
    document.getElementById('search-input').addEventListener('input', (e) => {
        const term = e.target.value.toLowerCase();
        renderProducts(allProducts.filter(p => p.nombre.toLowerCase().includes(term)));
    });
    // Filtro CORREGIDO (Ignora mayúsculas/minúsculas)
    document.getElementById('category-filter').addEventListener('change', (e) => {
        const selectedCat = e.target.value.toLowerCase(); // Convertimos selección a minúscula
        
        renderProducts(selectedCat === 'all' 
            ? allProducts 
            : allProducts.filter(p => p.categoria.toLowerCase() === selectedCat) // Convertimos producto a minúscula
        );
    });

    document.getElementById('chat-toggle').onclick = () => document.getElementById('chat-window').classList.toggle('d-none');
    document.getElementById('chat-close').onclick = () => document.getElementById('chat-window').classList.add('d-none');
    document.getElementById('chat-input').addEventListener('keypress', async (e) => {
        if(e.key === 'Enter') {
            const msg = e.target.value.trim();
            if (!msg) return;
            const chat = document.getElementById('chat-messages');
            chat.innerHTML += `<div class="msg-user">${msg}</div>`;
            e.target.value = '';
            chat.scrollTop = chat.scrollHeight;
            try {
                const res = await fetch(`${API_URL}/chatbot`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({mensaje:msg})});
                const data = await res.json();
                chat.innerHTML += `<div class="msg-bot">${data.respuesta}</div>`;
                chat.scrollTop = chat.scrollHeight;
            } catch(e) { console.error(e); }
        }
    });
}

// ABRIR MODAL DE EDICIÓN
        async function openEditModal(id) {
            try {
                // 1. Buscamos el producto actual en la BD (o en la lista cargada)
                const res = await fetch(`${API_URL}/productos`); // Traemos todos para buscar este
                const products = await res.json();
                const p = products.find(prod => prod.id === id);
                
                if(!p) return;

                // 2. Llenamos el formulario con los datos actuales
                document.getElementById('edit-id').value = p.id;
                document.getElementById('edit-nombre').value = p.nombre;
                document.getElementById('edit-precio').value = p.precio;
                document.getElementById('edit-stock').value = p.stock;
                document.getElementById('edit-tallas').value = p.tallas || '';
                document.getElementById('edit-descripcion').value = p.descripcion || '';
                document.getElementById('edit-imagen').value = ''; // Limpiamos el input de archivo

                // 3. Cargamos las categorías en el select del modal
                const resCat = await fetch(`${API_URL}/categorias`);
                const cats = await resCat.json();
                const selectCat = document.getElementById('edit-categoria');
                selectCat.innerHTML = '';
                cats.forEach(c => {
                    const selected = (c.nombre === p.categoria) ? 'selected' : '';
                    selectCat.innerHTML += `<option value="${c.nombre}" ${selected}>${c.nombre}</option>`;
                });

                // 4. Mostramos el modal
                new bootstrap.Modal(document.getElementById('editProductModal')).show();

            } catch (e) { console.error(e); }
        }

        // GUARDAR EDICIÓN (Submit del formulario)
        document.getElementById('edit-product-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const id = document.getElementById('edit-id').value;
            const formData = new FormData();
            
            // Agregamos los datos al paquete de envío
            formData.append('nombre', document.getElementById('edit-nombre').value);
            formData.append('precio', document.getElementById('edit-precio').value);
            formData.append('stock', document.getElementById('edit-stock').value);
            formData.append('categoria', document.getElementById('edit-categoria').value);
            formData.append('tallas', document.getElementById('edit-tallas').value);
            formData.append('descripcion', document.getElementById('edit-descripcion').value);

            // Solo agregamos la imagen si el usuario seleccionó una nueva
            const fileInput = document.getElementById('edit-imagen');
            if (fileInput.files.length > 0) {
                formData.append('imagen', fileInput.files[0]);
            }

            // Enviamos al servidor
            try {
                const res = await fetch(`${API_URL}/productos/${id}`, {
                    method: 'PUT', // Usamos PUT para editar
                    body: formData // Enviamos FormData (soporta archivos)
                });
                
                if (res.ok) {
                    Swal.fire('¡Actualizado!', 'El producto ha sido modificado.', 'success');
                    // Cerrar modal y recargar tabla
                    bootstrap.Modal.getInstance(document.getElementById('editProductModal')).hide();
                    loadAdminProducts();
                } else {
                    Swal.fire('Error', 'No se pudo actualizar.', 'error');
                }
            } catch (error) { console.error(error); }
        });