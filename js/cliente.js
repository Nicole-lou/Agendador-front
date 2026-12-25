import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/12.13.0/firebase-auth.js";
import { auth } from './firebase-config.js';

const API_URL = 'http://localhost:8080/agendamentos';

// ---------- estado ----------
let currentUser = null;
let agendamentos = [];   // lista atual de "Meus agendamentos"
let editandoId = null;   // id do agendamento em edição (null = nenhum)
 
// ---------- elementos ----------
const userInfo = document.querySelector('#user-info');
const userPhoto = document.querySelector('#user-photo');
const appointmentsContainer = document.querySelector('#user-appointments');
const clienteInput = document.querySelector('#cliente');
const dateInput = document.querySelector('#date');
const editModalEl = document.querySelector('#editModal');
 
// ---------- data mínima = hoje ----------
function hojeLocal() {
    const d = new Date();
    const ano = d.getFullYear();
    const mes = String(d.getMonth() + 1).padStart(2, '0');
    const dia = String(d.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
}
 
dateInput.min = hojeLocal();
dateInput.value = hojeLocal();
 
// ---------- modal de edição: reaproveita as opções do formulário principal ----------
['service', 'professional', 'time'].forEach(campo => {
    document.querySelector(`#edit-${campo}`).innerHTML =
        document.querySelector(`#${campo}`).innerHTML;
});
document.querySelector('#edit-date').min = hojeLocal();
 
// se a janela for fechada sem salvar, limpa o estado de edição
editModalEl.addEventListener('hidden.bs.modal', () => { editandoId = null; });
 
// ---------- autenticação ----------
onAuthStateChanged(auth, async (user) => {
    if (!user) {
        window.location.href = 'index-login.html';
        return;
    }

    currentUser = user;
    user.getIdToken().then(t => console.log(t));   // linha temporária
    exibirUsuario(user);
    preencherNomeCliente(user);
    carregarAgendamentos();
});
 
function exibirUsuario(user) {
    userInfo.textContent = user.displayName || user.email;
 
    if (user.photoURL) {
        userPhoto.src = user.photoURL;
        userPhoto.classList.remove('d-none');
    }
}
 
function preencherNomeCliente(user) {
    if (user.displayName) {
        clienteInput.value = user.displayName;
        clienteInput.readOnly = true;
    }
}
 
// ---------- helpers ----------
async function authHeaders(json = false) {
    // getIdToken() renova o token sozinho quando expira (ele vale 1 hora)
    const token = await currentUser.getIdToken();
    const headers = { 'Authorization': `Bearer ${token}` };
    if (json) headers['Content-Type'] = 'application/json';
    return headers;
}
 
function separarDataHora(iso) {
    const [data, horaCompleta] = iso.split('T');
    return { data, hora: horaCompleta.slice(0, 5) };
}
 
function formatarData(data) {
    return data.split('-').reverse().join('/');
}
 
function escapeHtml(texto) {
    const div = document.createElement('div');
    div.textContent = texto ?? '';
    return div.innerHTML;
}
 
function mensagemDeErro(status, padrao) {
    switch (status) {
        case 400: return 'Dados inválidos. Confira a data e o horário (não pode ser no passado).';
        case 403: return 'Você não tem permissão para alterar este agendamento.';
        case 404: return 'Agendamento não encontrado. Ele pode já ter sido cancelado.';
        case 409: return 'Esse horário já está ocupado para este serviço.';
        default: return padrao;
    }
}
 
// ---------- listagem ----------
async function carregarAgendamentos() {
    try {
        const response = await fetch(`${API_URL}/meus`, { headers: await authHeaders() });
        if (!response.ok) throw new Error('Erro ao buscar agendamentos');
 
        agendamentos = await response.json();
        renderizarAgendamentos();
    } catch (error) {
        console.error('Erro ao carregar agendamentos:', error);
        appointmentsContainer.innerHTML =
            `<p class="text-danger">Não foi possível carregar seus agendamentos.</p>`;
    }
}
 
function renderizarAgendamentos() {
    if (agendamentos.length === 0) {
        appointmentsContainer.innerHTML = `
            <div class="col-12">
                <p class="text-muted text-center">Nenhum agendamento marcado.</p>
            </div>`;
        return;
    }
 
    appointmentsContainer.innerHTML = agendamentos.map(ag => {
        const { data, hora } = separarDataHora(ag.dataHoraAgendamento);
        const futuro = new Date(ag.dataHoraAgendamento) > new Date();
 
        const rodape = futuro
            ? `<div class="d-flex gap-2 mt-3">
                   <button class="btn btn-sm btn-editar" onclick="editarAgendamento(${ag.id})">Editar</button>
                   <button class="btn btn-sm btn-outline-danger" onclick="cancelarAgendamento(${ag.id})">Cancelar</button>
               </div>`
            : `<div class="mt-3"><span class="badge text-bg-secondary">Concluído</span></div>`;
 
        return `
            <div class="col-md-6">
                <div class="card appointment-card p-3">
                    <h6 class="fw-bold mb-1">${escapeHtml(ag.servico)}</h6>
                    <p class="mb-1 text-muted">Profissional: ${escapeHtml(ag.profissional)}</p>
                    <p class="mb-0">${formatarData(data)} às ${hora}</p>
                    ${rodape}
                </div>
            </div>`;
    }).join('');
}
 
// ---------- criar agendamento ----------
function lerFormulario() {
    const servico = document.querySelector('#service').value;
    const profissional = document.querySelector('#professional').value;
    const data = document.querySelector('#date').value;
    const hora = document.querySelector('#time').value;
    const cliente = clienteInput.value.trim();
    const telefoneCliente = document.querySelector('#telefoneCliente').value.trim();
 
    if (!cliente || !telefoneCliente) {
        alert('Preencha seu nome e telefone.');
        return null;
    }
    if (!data) {
        alert('Escolha uma data.');
        return null;
    }
 
    const dataHoraAgendamento = `${data}T${hora}:00`;
    if (new Date(dataHoraAgendamento) < new Date()) {
        alert('Escolha uma data e horário futuros.');
        return null;
    }
 
    return { servico, profissional, dataHoraAgendamento, cliente, telefoneCliente };
}
 
function mostrarConfirmacao(payload) {
    const { data, hora } = separarDataHora(payload.dataHoraAgendamento);
    document.querySelector('#modal-details').textContent =
        `${payload.servico} com ${payload.profissional} em ${formatarData(data)} às ${hora}`;
    new bootstrap.Modal(document.querySelector('#successModal')).show();
}
 
window.bookAppointment = async function () {
    const payload = lerFormulario();
    if (!payload) return;
 
    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: await authHeaders(true),
            body: JSON.stringify(payload)
        });
 
        if (!response.ok) {
            throw new Error(mensagemDeErro(response.status, 'Não foi possível concluir o agendamento.'));
        }
 
        await carregarAgendamentos();   // primeiro atualiza a lista
        mostrarConfirmacao(payload);    // depois mostra o modal
    } catch (error) {
        console.error('Erro ao agendar:', error);
        alert(error.message);
    }
};
 
// ---------- editar (modal) ----------
async function enviarAlteracao(id, payload) {
    const response = await fetch(`${API_URL}/${id}`, {
        method: 'PUT',
        headers: await authHeaders(true),
        body: JSON.stringify(payload)
    });
 
    if (!response.ok) {
        throw new Error(mensagemDeErro(response.status, 'Não foi possível salvar as alterações.'));
    }
    return response.json();
}
 
window.editarAgendamento = function (id) {
    const ag = agendamentos.find(a => a.id === id);
    if (!ag) return;
 
    const { data, hora } = separarDataHora(ag.dataHoraAgendamento);
 
    editandoId = id;
    document.querySelector('#edit-service').value = ag.servico;
    document.querySelector('#edit-professional').value = ag.profissional;
    document.querySelector('#edit-date').value = data;
    document.querySelector('#edit-time').value = hora;
    document.querySelector('#edit-telefone').value = ag.telefoneCliente;
 
    bootstrap.Modal.getOrCreateInstance(editModalEl).show();
};
 
window.salvarEdicao = async function () {
    const ag = agendamentos.find(a => a.id === editandoId);
    if (!ag) return;
 
    const data = document.querySelector('#edit-date').value;
    const hora = document.querySelector('#edit-time').value;
    const telefoneCliente = document.querySelector('#edit-telefone').value.trim();
 
    if (!data || !telefoneCliente) {
        alert('Preencha a data e o telefone.');
        return;
    }
 
    const dataHoraAgendamento = `${data}T${hora}:00`;
    if (new Date(dataHoraAgendamento) < new Date()) {
        alert('Escolha uma data e horário futuros.');
        return;
    }
 
    const payload = {
        servico: document.querySelector('#edit-service').value,
        profissional: document.querySelector('#edit-professional').value,
        dataHoraAgendamento,
        produto: ag.produto,
        cliente: ag.cliente,
        telefoneCliente
    };
 
    try {
        await enviarAlteracao(editandoId, payload);
        bootstrap.Modal.getInstance(editModalEl).hide();
        await carregarAgendamentos();
    } catch (error) {
        console.error('Erro ao editar:', error);
        alert(error.message);
    }
};
 
// ---------- cancelar ----------
window.cancelarAgendamento = async function (id) {
    if (!confirm('Tem certeza que deseja cancelar este agendamento?')) return;
 
    try {
        const response = await fetch(`${API_URL}/${id}`, {
            method: 'DELETE',
            headers: await authHeaders()
        });
 
        if (!response.ok) {
            throw new Error(mensagemDeErro(response.status, 'Não foi possível cancelar o agendamento.'));
        }
 
        await carregarAgendamentos();
    } catch (error) {
        console.error('Erro ao cancelar:', error);
        alert(error.message);
    }
};
 
// ---------- modal de confirmação e logout ----------
window.closeModal = function () {
    const modalEl = document.querySelector('#successModal');
    const modal = bootstrap.Modal.getInstance(modalEl);
    if (modal) modal.hide();
};
 
window.logout = function () {
    signOut(auth)
        .then(() => window.location.href = 'index-login.html')
        .catch((error) => console.error('Erro ao sair:', error));
};