(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const authService = window.facilityFirebase?.auth || null;
  const db = window.facilityFirebase?.db || null;
  const firebaseReady = Boolean(window.facilityFirebase?.ready && authService && db);
  const guestStorageKey = "facilityAI_guest_chats_v1";

  let chats = [];
  let currentChat = null;
  let currentUser = null;
  let authMode = "login";
  let sending = false;

  const els = {
    sidebar: $("sidebar"), historyBox: $("historyBox"), welcome: $("welcome"),
    welcomeText: $("welcomeText"), messages: $("messages"), input: $("messageInput"),
    sendBtn: $("sendBtn"), chatForm: $("chatForm"), authBackdrop: $("authBackdrop"),
    authForm: $("authForm"), authTitle: $("authTitle"), authDescription: $("authDescription"),
    nameField: $("nameField"), authName: $("authName"), authEmail: $("authEmail"),
    authPassword: $("authPassword"), authError: $("authError"), authSubmit: $("authSubmit"),
    switchAuth: $("switchAuth"), switchPrompt: $("switchPrompt"),
    forgotPassword: $("forgotPassword"), profileName: $("profileName"),
    profileStatus: $("profileStatus"), profileAvatar: $("profileAvatar"),
    topAccount: $("topAccount"), sideAccount: $("sideAccount")
  };

  const greetings = [
    "Pode começar por aqui. Estou pronto para ajudar você a explorar suas ideias.",
    "Que bom ter você por aqui! O que vamos construir hoje?",
    "Sua próxima ideia pode começar com uma pergunta. Como posso ajudar?"
  ];

  function setConnection(status) {
    if (els.profileStatus) els.profileStatus.textContent = status;
  }

  function makeId() {
    return "chat_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
  }

  function friendlyError(error) {
    const code = error?.code || "";
    const map = {
      "auth/invalid-email": "Confira o formato do e-mail.",
      "auth/user-disabled": "Esta conta está desativada.",
      "auth/user-not-found": "Não encontramos uma conta com esse e-mail.",
      "auth/wrong-password": "E-mail ou senha incorretos.",
      "auth/invalid-credential": "E-mail ou senha incorretos.",
      "auth/email-already-in-use": "Este e-mail já possui uma conta.",
      "auth/weak-password": "A senha precisa ter pelo menos 6 caracteres.",
      "auth/network-request-failed": "Falha de conexão. Verifique sua internet.",
      "auth/too-many-requests": "Muitas tentativas. Aguarde um pouco e tente novamente.",
      "permission-denied": "O Firebase bloqueou esta operação. Confira as regras do Firestore."
    };
    return map[code] || error?.message || "Não foi possível concluir. Tente novamente.";
  }

  function showAuthError(message = "") {
    if (els.authError) els.authError.textContent = message;
  }

  function openAuth(mode = "login") {
    if (!firebaseReady) {
      alert("O Firebase ainda não está configurado. Confira o arquivo firebase.js e a conexão.");
      return;
    }
    authMode = mode;
    showAuthError("");
    els.authForm?.reset();
    const registering = authMode === "register";
    els.authTitle.textContent = registering ? "Crie sua conta" : "Entre na sua conta";
    els.authDescription.textContent = registering
      ? "Crie seu acesso para manter suas conversas salvas."
      : "Acesse suas conversas de qualquer dispositivo.";
    els.nameField.hidden = !registering;
    els.authName.required = registering;
    els.authPassword.autocomplete = registering ? "new-password" : "current-password";
    els.authSubmit.textContent = registering ? "Criar conta" : "Entrar";
    els.switchPrompt.textContent = registering ? "Já tem uma conta?" : "Ainda não tem conta?";
    els.switchAuth.textContent = registering ? "Entrar" : "Criar conta";
    els.forgotPassword.hidden = registering;
    els.authBackdrop.classList.add("show");
    els.authBackdrop.setAttribute("aria-hidden", "false");
    setTimeout(() => (registering ? els.authName : els.authEmail)?.focus(), 50);
  }

  function closeAuth() {
    els.authBackdrop.classList.remove("show");
    els.authBackdrop.setAttribute("aria-hidden", "true");
    showAuthError("");
  }

  function updateAccountUI(user) {
    const name = user?.displayName || user?.email?.split("@")[0] || "Visitante";
    els.profileName.textContent = name;
    els.profileAvatar.textContent = name.charAt(0).toUpperCase();
    els.profileStatus.textContent = user ? "Conta conectada" : "Modo visitante";
    els.topAccount.textContent = user ? "Sair da conta" : "Entrar / Cadastrar";
    els.sideAccount.textContent = user ? "Sair da conta" : "Entrar";
  }

  function showWelcome(show) {
    els.welcome.style.display = show ? "block" : "none";
    els.messages.style.display = show ? "none" : "flex";
  }

  function renderMessage(message) {
    const item = document.createElement("article");
    item.className = "message " + (message.role === "user" ? "user" : "assistant");

    const avatar = document.createElement("div");
    avatar.className = "message-avatar";
    avatar.textContent = message.role === "user" ? "V" : "F";

    const content = document.createElement("div");
    content.className = "message-content";

    const name = document.createElement("div");
    name.className = "message-name";
    name.textContent = message.role === "user" ? (currentUser?.displayName || "Você") : "Facility AI";

    const text = document.createElement("div");
    text.className = "message-text";
    text.textContent = message.text || "";

    content.append(name, text);
    item.append(avatar, content);
    els.messages.appendChild(item);
    els.messages.scrollTop = els.messages.scrollHeight;
  }

  function renderCurrentMessages() {
    els.messages.replaceChildren();
    if (!currentChat || !Array.isArray(currentChat.messages)) return;
    currentChat.messages.forEach(renderMessage);
    els.messages.scrollTop = els.messages.scrollHeight;
  }

  function renderHistory() {
    els.historyBox.replaceChildren();
    chats.forEach((chat) => {
      const row = document.createElement("div");
      row.className = "history-row";

      const open = document.createElement("button");
      open.type = "button";
      open.className = "history-item" + (currentChat?.id === chat.id ? " active" : "");
      const title = document.createElement("span");
      title.className = "history-title";
      title.textContent = chat.title || "Nova conversa";
      open.appendChild(title);
      open.addEventListener("click", () => openChat(chat.id));

      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "delete-chat";
      remove.title = "Excluir conversa";
      remove.setAttribute("aria-label", "Excluir conversa");
      remove.textContent = "×";
      remove.addEventListener("click", (event) => {
        event.stopPropagation();
        deleteChat(chat.id);
      });

      row.append(open, remove);
      els.historyBox.appendChild(row);
    });
  }

  function persistGuestChats() {
    if (currentUser) return;
    try { localStorage.setItem(guestStorageKey, JSON.stringify(chats)); }
    catch (error) { console.warn("Não foi possível salvar conversas neste dispositivo:", error); }
  }

  function loadGuestChats() {
    try {
      const saved = JSON.parse(localStorage.getItem(guestStorageKey) || "[]");
      chats = Array.isArray(saved) ? saved : [];
    } catch {
      chats = [];
    }
    renderHistory();
    if (chats.length) openChat(chats[0].id);
    else createChat();
  }

  async function loadUserChats(user) {
    try {
      const snapshot = await db.collection("users").doc(user.uid).collection("chats")
        .orderBy("updatedAt", "desc").limit(50).get();
      chats = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
      renderHistory();
      if (chats.length) openChat(chats[0].id);
      else createChat();
    } catch (error) {
      console.error("Erro ao carregar conversas:", error);
      setConnection("Erro ao carregar histórico");
      alert("Sua conta entrou, mas não foi possível carregar o histórico: " + friendlyError(error));
      chats = [];
      createChat();
    }
  }

  async function saveCurrentChat() {
    if (!currentChat) return;
    currentChat.updatedAt = Date.now();
    if (!currentUser) {
      persistGuestChats();
      renderHistory();
      return;
    }
    try {
      await db.collection("users").doc(currentUser.uid).collection("chats")
        .doc(currentChat.id).set({
          title: currentChat.title || "Nova conversa",
          messages: currentChat.messages || [],
          updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        }, { merge: true });
    } catch (error) {
      console.error("Erro ao salvar conversa:", error);
      setConnection("Falha ao salvar");
    }
    renderHistory();
  }

  function createChat() {
    const chat = { id: makeId(), title: "Nova conversa", messages: [], updatedAt: Date.now() };
    chats.unshift(chat);
    currentChat = chat;
    showWelcome(true);
    els.welcomeText.textContent = greetings[Math.floor(Math.random() * greetings.length)];
    els.messages.replaceChildren();
    renderHistory();
    persistGuestChats();
    els.sidebar.classList.remove("open");
    return chat;
  }

  function openChat(id) {
    const chat = chats.find((item) => item.id === id);
    if (!chat) return;
    currentChat = chat;
    showWelcome(false);
    renderCurrentMessages();
    renderHistory();
    els.sidebar.classList.remove("open");
  }

  async function deleteChat(id) {
    const chat = chats.find((item) => item.id === id);
    if (!chat || !confirm("Excluir esta conversa?")) return;
    chats = chats.filter((item) => item.id !== id);
    if (currentUser) {
      try {
        await db.collection("users").doc(currentUser.uid).collection("chats").doc(id).delete();
      } catch (error) {
        console.error("Erro ao excluir conversa:", error);
        alert("Não foi possível excluir no servidor: " + friendlyError(error));
      }
    }
    if (currentChat?.id === id) {
      currentChat = null;
      if (chats.length) openChat(chats[0].id);
      else createChat();
    }
    persistGuestChats();
    renderHistory();
  }

  async function sendMessage(rawText) {
    const text = rawText.trim();
    if (!text || sending) return;
    if (!currentChat) createChat();

    sending = true;
    els.sendBtn.disabled = true;
    const userMessage = { role: "user", text, createdAt: Date.now() };
    currentChat.messages.push(userMessage);
    if (currentChat.messages.length === 1) {
      currentChat.title = text.length > 35 ? text.slice(0, 35) + "…" : text;
    }
    showWelcome(false);
    renderMessage(userMessage);
    els.input.value = "";
    els.input.style.height = "auto";
    renderHistory();
    await saveCurrentChat();

    // Resposta provisória honesta: a integração com um modelo de IA ainda não foi conectada.
    const reply = {
      role: "assistant",
      text: "Recebi sua mensagem! A interface e o salvamento das conversas já estão preparados, mas o mecanismo de respostas por IA ainda precisa ser conectado com segurança ao servidor."
    };
    currentChat.messages.push(reply);
    renderMessage(reply);
    await saveCurrentChat();

    sending = false;
    els.sendBtn.disabled = false;
    els.input.focus();
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    showAuthError("");
    if (!firebaseReady) return showAuthError("Firebase não está configurado.");
    const email = els.authEmail.value.trim();
    const password = els.authPassword.value;
    const registering = authMode === "register";
    if (registering && !els.authName.value.trim()) return showAuthError("Digite seu nome.");
    els.authSubmit.disabled = true;
    els.authSubmit.textContent = registering ? "Criando..." : "Entrando...";
    try {
      if (registering) {
        const credential = await authService.createUserWithEmailAndPassword(email, password);
        await credential.user.updateProfile({ displayName: els.authName.value.trim() });
      } else {
        await authService.signInWithEmailAndPassword(email, password);
      }
      closeAuth();
    } catch (error) {
      showAuthError(friendlyError(error));
    } finally {
      els.authSubmit.disabled = false;
      els.authSubmit.textContent = registering ? "Criar conta" : "Entrar";
    }
  }

  async function resetPassword() {
    const email = els.authEmail.value.trim();
    if (!email) return showAuthError("Digite seu e-mail primeiro.");
    try {
      await authService.sendPasswordResetEmail(email);
      showAuthError("Se esse e-mail estiver cadastrado, você receberá as instruções de recuperação.");
    } catch (error) {
      showAuthError(friendlyError(error));
    }
  }

  async function accountAction() {
    if (currentUser) {
      if (confirm("Deseja sair da sua conta?")) {
        try { await authService.signOut(); }
        catch (error) { alert(friendlyError(error)); }
      }
    } else {
      openAuth("login");
    }
  }

  function bindEvents() {
    $("newChat").addEventListener("click", createChat);
    els.topAccount.addEventListener("click", accountAction);
    els.sideAccount.addEventListener("click", accountAction);
    $("menuBtn").addEventListener("click", () => els.sidebar.classList.toggle("open"));
    $("closeAuth").addEventListener("click", closeAuth);
    els.authBackdrop.addEventListener("click", (event) => {
      if (event.target === els.authBackdrop) closeAuth();
    });
    els.switchAuth.addEventListener("click", () => openAuth(authMode === "login" ? "register" : "login"));
    els.authForm.addEventListener("submit", handleAuthSubmit);
    els.forgotPassword.addEventListener("click", resetPassword);
    els.chatForm.addEventListener("submit", (event) => {
      event.preventDefault();
      sendMessage(els.input.value);
    });
    els.input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage(els.input.value);
      }
    });
    els.input.addEventListener("input", () => {
      els.input.style.height = "auto";
      els.input.style.height = Math.min(els.input.scrollHeight, 150) + "px";
    });
    document.querySelectorAll("[data-prompt]").forEach((button) => {
      button.addEventListener("click", () => {
        els.input.value = button.dataset.prompt || "";
        els.input.focus();
        sendMessage(els.input.value);
      });
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        closeAuth();
        els.sidebar.classList.remove("open");
      }
    });
  }

  function start() {
    bindEvents();
    updateAccountUI(null);
    if (!firebaseReady) {
      setConnection("Modo visitante");
      loadGuestChats();
      console.warn("Firebase não inicializado. Login e sincronização estão indisponíveis.");
      return;
    }
    authService.onAuthStateChanged(async (user) => {
      currentUser = user || null;
      updateAccountUI(currentUser);
      if (currentUser) await loadUserChats(currentUser);
      else loadGuestChats();
    });
  }

  start();
})();