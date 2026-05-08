// App State
let properties = [];
let currentUser = JSON.parse(localStorage.getItem('rentkro_user')) || null;
let userWishlist = [];
let userChats = [];
let currentFilter = '';
let activeChatId = null;

// Initialization
document.addEventListener('DOMContentLoaded', () => {
  const theme = localStorage.getItem('rentkro_theme') || 'light';
  document.documentElement.setAttribute('data-theme', theme);

  firebase.auth().onAuthStateChanged((user) => {
    if (user) {
      db.ref(`rentkro/users/${user.uid}`).on('value', (snap) => {
        if (snap.exists()) {
          const data = snap.val();
          currentUser = { uid: user.uid, email: user.email, name: data.name, role: data.role, membership: data.membership, requirement: data.requirement };
          userWishlist = data.wishlist ? Object.keys(data.wishlist) : [];
          localStorage.setItem('rentkro_user', JSON.stringify(currentUser));
          
          if (document.getElementById('main-app').classList.contains('active-screen')) {
             initApp();
          }
        }
      });
      
      // Listen for Chats involving the current user
      db.ref(`rentkro/chats`).on('value', snap => {
        userChats = [];
        if (snap.exists()) {
          snap.forEach(child => {
            const chat = { id: child.key, ...child.val() };
            if (chat.customerUid === user.uid || chat.landlordUid === user.uid) {
              userChats.push(chat);
            }
          });
          userChats.sort((a,b) => b.lastUpdated - a.lastUpdated);
        }
        
        if (document.getElementById('view-messages').classList.contains('active-view')) {
          renderMessagesList();
        }
        
        // If currently in a chat, re-render messages
        if (activeChatId) {
          renderChatMessages();
        }
      });
      
    } else {
      currentUser = null;
      localStorage.removeItem('rentkro_user');
    }
  });

  db.ref('rentkro/properties').on('value', (snap) => {
    properties = [];
    if (snap.exists()) {
      const data = snap.val();
      Object.keys(data).forEach(k => properties.push({ id: k, ...data[k] }));
      properties.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    
    if (document.getElementById('main-app').classList.contains('active-screen')) {
      if (currentUser && currentUser.role === 'customer') {
        renderCustomerProperties(document.getElementById('search-input') ? document.getElementById('search-input').value : '');
      } else if (currentUser && currentUser.role === 'landlord') {
        renderLandlordProperties();
      }
    }
  });

  setTimeout(() => {
    document.getElementById('splash').classList.remove('active-screen');
    if (currentUser) {
      document.getElementById('main-app').classList.add('active-screen');
      initApp();
    } else {
      document.getElementById('auth').classList.add('active-screen');
    }
  }, 2000);
});

function toggleTheme() {
  const currentTheme = document.documentElement.getAttribute('data-theme');
  const newTheme = currentTheme === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', newTheme);
  localStorage.setItem('rentkro_theme', newTheme);
}

// Auth Logic
function showAuthView(view) {
  if (view === 'login') {
    document.getElementById('login-form').style.display = 'block';
    document.getElementById('register-form').style.display = 'none';
    document.getElementById('auth-title').textContent = 'Welcome Back';
    document.getElementById('auth-subtitle').textContent = 'Login to continue to Rent Kro Premium';
  } else {
    document.getElementById('login-form').style.display = 'none';
    document.getElementById('register-form').style.display = 'block';
    document.getElementById('auth-title').textContent = 'Create Account';
    document.getElementById('auth-subtitle').textContent = 'Join Rent Kro Premium today';
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const btn = document.getElementById('reg-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Processing...';
  
  const name = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const role = document.querySelector('input[name="reg-role"]:checked').value;
  
  try {
    const userCredential = await firebase.auth().createUserWithEmailAndPassword(email, password);
    const user = userCredential.user;
    await db.ref(`rentkro/users/${user.uid}`).set({ name, email, role, membership: 'basic', createdAt: Date.now() });
    showToast("Registration Successful!");
    document.getElementById('auth').classList.remove('active-screen');
    document.getElementById('main-app').classList.add('active-screen');
  } catch (error) {
    showToast(error.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Create Account <i class="fas fa-user-plus"></i>';
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const btn = document.getElementById('login-btn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Authenticating...';
  
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  
  try {
    await firebase.auth().signInWithEmailAndPassword(email, password);
    showToast("Login Successful!");
    document.getElementById('auth').classList.remove('active-screen');
    document.getElementById('main-app').classList.add('active-screen');
  } catch (error) {
    showToast("Invalid credentials or user not found.");
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Sign In <i class="fas fa-arrow-right"></i>';
  }
}

function logout() {
  firebase.auth().signOut().then(() => {
    document.getElementById('main-app').classList.remove('active-screen');
    document.getElementById('auth').classList.add('active-screen');
    document.getElementById('login-form').reset();
    document.getElementById('register-form').reset();
  });
}

// Nav Logic
function switchView(viewId, btn) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active-view'));
  document.getElementById('view-' + viewId).classList.add('active-view');
  
  if (btn) {
    const navGroup = currentUser && currentUser.role === 'customer' ? 'nav-customer' : 'nav-landlord';
    document.querySelectorAll(`#${navGroup} .nav-item`).forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
  }
  
  if (viewId === 'messages') {
    renderMessagesList();
  }
}

function initApp() {
  if (!currentUser) return;
  const displayName = currentUser.name || currentUser.email.split('@')[0];
  
  document.getElementById('welcome-name').textContent = displayName;
  document.getElementById('profile-name').textContent = displayName;
  document.getElementById('profile-role').textContent = currentUser.role === 'customer' ? 'Premium Customer' : 'Verified Landlord';

  if (currentUser.role === 'customer') {
    document.getElementById('nav-customer').style.display = 'flex';
    document.getElementById('nav-landlord').style.display = 'none';
    
    document.getElementById('customer-requirements').style.display = 'block';
    if(currentUser.requirement) document.getElementById('req-latest-search').innerHTML = `<strong>Looking for:</strong> "${currentUser.requirement}"`;
    
    if (!document.querySelector('.view.active-view') || document.getElementById('view-landlord-home').classList.contains('active-view')) {
       switchView('customer-home', document.querySelector('#nav-customer .nav-item'));
    }
    renderCustomerProperties(document.getElementById('search-input') ? document.getElementById('search-input').value : '');
    updateMembershipUI();
  } else {
    document.getElementById('nav-customer').style.display = 'none';
    document.getElementById('nav-landlord').style.display = 'flex';
    document.getElementById('customer-requirements').style.display = 'none';
    
    if (!document.querySelector('.view.active-view') || document.getElementById('view-customer-home').classList.contains('active-view')) {
      switchView('landlord-home', document.querySelector('#nav-landlord .nav-item'));
    }
    renderLandlordProperties();
  }
  
  document.getElementById('user-avatar').src = `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=6366f1&color=fff&bold=true`;
}

// Property Rendering
function selectChip(element, keyword) {
  document.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
  element.classList.add('active');
  currentFilter = keyword;
  renderCustomerProperties(document.getElementById('search-input').value);
}

function renderCustomerProperties(searchText = '') {
  const container = document.getElementById('customer-property-list');
  const filtered = properties.filter(p => {
    const searchMatch = p.title.toLowerCase().includes(searchText.toLowerCase()) || p.location.toLowerCase().includes(searchText.toLowerCase());
    const chipMatch = currentFilter === '' || p.title.toLowerCase().includes(currentFilter) || (p.desc && p.desc.toLowerCase().includes(currentFilter));
    return searchMatch && chipMatch;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="glass-panel" style="text-align:center; padding:40px 20px; border-radius:20px;">
        <i class="fas fa-search" style="font-size:3rem; margin-bottom:10px; color:var(--text-sec); opacity:0.5;"></i>
        <p style="color:var(--text-sec); font-weight:600;">No properties match your search.</p>
      </div>`;
    return;
  }
  container.innerHTML = filtered.map(p => createPropertyCard(p)).join('');
}

function renderLandlordProperties() {
  if (!currentUser) return;
  const container = document.getElementById('landlord-property-list');
  const myProps = properties.filter(p => p.landlordUid === currentUser.uid);
  document.getElementById('total-props').textContent = myProps.length;

  if (myProps.length === 0) {
    container.innerHTML = `
      <div class="glass-panel" style="text-align:center; padding:40px 20px; border-radius:20px; color:var(--text-sec)">
        <i class="fas fa-home" style="font-size:3rem; margin-bottom:10px; opacity:0.5;"></i>
        <p style="font-weight:600;">You haven't listed any properties yet.</p>
        <button class="btn-primary" style="margin:20px auto 0;" onclick="switchView('landlord-add', document.querySelectorAll('#nav-landlord .nav-item')[2])">Create Listing</button>
      </div>`;
    return;
  }
  container.innerHTML = myProps.map(p => createPropertyCard(p)).join('');
}

function createPropertyCard(p) {
  const isPremium = currentUser && currentUser.membership === 'premium';
  const priceDisplay = isPremium ? Math.round(p.price * 0.9) : p.price;
  const isWished = userWishlist.includes(p.id);
  
  return `
    <div class="property-card glass-panel" onclick="openPropertyDetail('${p.id}')">
      ${isPremium && currentUser.role === 'customer' ? '<div class="premium-badge"><i class="fas fa-star"></i> 10% OFF</div>' : ''}
      <div class="property-img-wrap">
        <img src="${p.image}" alt="${p.title}" loading="lazy">
        <div class="property-price">₹${priceDisplay.toLocaleString()}<span>/mo</span></div>
        ${isWished ? `<div style="position:absolute; top:12px; right:12px; background:rgba(255,255,255,0.9); color:var(--danger); width:36px; height:36px; border-radius:50%; display:flex; align-items:center; justify-content:center; box-shadow:0 4px 10px rgba(0,0,0,0.1);"><i class="fas fa-heart"></i></div>` : ''}
      </div>
      <div class="property-info">
        <h3 class="property-title">${p.title}</h3>
        <p class="property-loc"><i class="fas fa-map-marker-alt" style="color:var(--primary)"></i> ${p.location}</p>
        <div class="property-specs">
          <span><i class="fas fa-bed"></i> ${p.beds} Bed</span>
          <span><i class="fas fa-bath"></i> ${p.baths} Bath</span>
          <span style="margin-left:auto; color:var(--success); font-weight:800; font-size:.8rem; display:flex; align-items:center; gap:4px;"><i class="fas fa-circle" style="font-size:8px;"></i> Available</span>
        </div>
      </div>
    </div>
  `;
}

function filterProperties(text) { renderCustomerProperties(text); }

function saveSearchRequirement(text) {
  if (!text || text.trim() === '' || !currentUser || currentUser.role !== 'customer') return;
  db.ref(`rentkro/users/${currentUser.uid}`).update({ requirement: text.trim() });
}

// Detail View
let currentPropertyId = null;

function openPropertyDetail(id) {
  const p = properties.find(prop => prop.id === id);
  if (!p) return;
  
  currentPropertyId = id;
  const isPremium = currentUser && currentUser.membership === 'premium';
  const priceDisplay = isPremium ? Math.round(p.price * 0.9) : p.price;

  document.getElementById('detail-img').src = p.image;
  document.getElementById('detail-price').innerHTML = `₹${priceDisplay.toLocaleString()}<span>/mo</span>`;
  document.getElementById('detail-title').textContent = p.title;
  document.getElementById('detail-location').textContent = p.location;
  document.getElementById('detail-beds').textContent = p.beds;
  document.getElementById('detail-baths').textContent = p.baths;
  document.getElementById('detail-desc').textContent = p.desc;
  
  const wIcon = document.getElementById('wishlist-icon');
  if (userWishlist.includes(id)) { wIcon.classList.replace('far', 'fas'); } 
  else { wIcon.classList.replace('fas', 'far'); }
  
  document.getElementById('view-property-detail').style.display = 'block';
  document.body.style.overflow = 'hidden';
}

function closePropertyDetail() {
  document.getElementById('view-property-detail').style.display = 'none';
  document.body.style.overflow = 'auto';
}

function toggleWishlist() {
  if (!currentUser || currentUser.role !== 'customer' || !currentPropertyId) return showToast("Only customers can save favorites!");
  
  const ref = db.ref(`rentkro/users/${currentUser.uid}/wishlist/${currentPropertyId}`);
  if (userWishlist.includes(currentPropertyId)) { ref.remove(); showToast("Removed from wishlist"); } 
  else { ref.set(true); showToast("Added to wishlist!"); }
  
  const wIcon = document.getElementById('wishlist-icon');
  wIcon.classList.toggle('fas'); wIcon.classList.toggle('far');
}

// MESSAGING SYSTEM
function rentNow() {
  if (currentUser.role === 'landlord') return showToast("Landlords cannot rent properties!");
  
  const p = properties.find(prop => prop.id === currentPropertyId);
  if(!p) return;

  // Generate a predictable chat ID between this customer and property/landlord
  const chatId = `${currentUser.uid}_${p.id}`;
  
  db.ref(`rentkro/chats/${chatId}`).once('value', snap => {
    if (!snap.exists()) {
      // Create new chat
      db.ref(`rentkro/chats/${chatId}`).set({
        propertyId: p.id,
        propertyTitle: p.title,
        landlordUid: p.landlordUid,
        landlordName: p.landlordName,
        customerUid: currentUser.uid,
        customerName: currentUser.name || currentUser.email,
        lastMessage: "Hi, I am interested in renting this property.",
        lastUpdated: Date.now()
      });
      // Push first message
      db.ref(`rentkro/chats/${chatId}/messages`).push({
        senderId: currentUser.uid,
        text: "Hi, I am interested in renting this property.",
        timestamp: Date.now()
      });
    }
    
    closePropertyDetail();
    openChat(chatId);
  });
}

function renderMessagesList() {
  const container = document.getElementById('messages-list');
  if (userChats.length === 0) {
    container.innerHTML = `
      <div class="glass-panel" style="text-align:center; padding:40px 20px; border-radius:20px;">
        <i class="fas fa-comments" style="font-size:3rem; margin-bottom:10px; color:var(--text-sec); opacity:0.5;"></i>
        <p style="color:var(--text-sec); font-weight:600;">No active messages yet.</p>
      </div>`;
    return;
  }
  
  container.innerHTML = userChats.map(chat => {
    // Determine the name to display based on my role
    const otherName = currentUser.role === 'customer' ? chat.landlordName : chat.customerName;
    const initial = otherName ? otherName.charAt(0).toUpperCase() : 'U';
    
    return `
    <div class="chat-card glass-panel" onclick="openChat('${chat.id}')">
      <div class="chat-avatar">${initial}</div>
      <div class="chat-info">
        <h4>${otherName} <span>${new Date(chat.lastUpdated).toLocaleDateString()}</span></h4>
        <p style="font-size:0.8rem; color:var(--primary); font-weight:600; margin-bottom:4px;">${chat.propertyTitle}</p>
        <p>${chat.lastMessage || 'Open chat to view messages.'}</p>
      </div>
    </div>
  `}).join('');
}

function openChat(chatId) {
  activeChatId = chatId;
  const chat = userChats.find(c => c.id === chatId);
  if (!chat) return; // Wait for Firebase to sync it
  
  const otherName = currentUser.role === 'customer' ? chat.landlordName : chat.customerName;
  document.getElementById('chat-title').textContent = otherName;
  document.getElementById('chat-subtitle').textContent = chat.propertyTitle;
  
  document.getElementById('view-chat-detail').style.display = 'flex';
  renderChatMessages();
}

function closeChat() {
  activeChatId = null;
  document.getElementById('view-chat-detail').style.display = 'none';
}

function renderChatMessages() {
  if (!activeChatId) return;
  const chat = userChats.find(c => c.id === activeChatId);
  if (!chat) return;
  
  const container = document.getElementById('chat-messages-container');
  const msgs = chat.messages ? Object.values(chat.messages) : [];
  
  container.innerHTML = msgs.map(m => {
    const isMine = m.senderId === currentUser.uid;
    const timeStr = new Date(m.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return `
      <div class="msg-bubble ${isMine ? 'msg-sent' : 'msg-received'}">
        ${m.text}
        <span class="msg-time">${timeStr}</span>
      </div>
    `;
  }).join('');
  
  // Auto scroll to bottom
  container.scrollTop = container.scrollHeight;
}

function sendMessage() {
  if (!activeChatId) return;
  const input = document.getElementById('chat-input');
  const text = input.value.trim();
  if (!text) return;
  
  // Push message
  db.ref(`rentkro/chats/${activeChatId}/messages`).push({
    senderId: currentUser.uid,
    text: text,
    timestamp: Date.now()
  });
  
  // Update last message
  db.ref(`rentkro/chats/${activeChatId}`).update({
    lastMessage: text,
    lastUpdated: Date.now()
  });
  
  input.value = '';
}

function handleChatEnter(e) {
  if (e.key === 'Enter') sendMessage();
}

// Landlord Add Property logic
function previewImage(event) {
  const file = event.target.files[0];
  if(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
      document.getElementById('upload-preview').src = e.target.result;
      document.getElementById('upload-preview').style.display = 'block';
      document.getElementById('upload-icon').style.display = 'none';
      document.getElementById('upload-text').textContent = 'Image Selected';
    }
    reader.readAsDataURL(file);
  }
}

async function handleAddProperty(e) {
  e.preventDefault();
  const btn = document.getElementById('btn-post-prop');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Uploading...';
  
  const file = document.getElementById('prop-image-file').files[0];
  let imageUrl = 'https://images.unsplash.com/photo-1560518883-ce09059eeffa?auto=format&fit=crop&w=800&q=80'; // default fallback
  
  try {
    if (file) {
      const storageRef = firebase.storage().ref('rentkro_images/' + Date.now() + '_' + file.name);
      const snapshot = await storageRef.put(file);
      imageUrl = await snapshot.ref.getDownloadURL();
    }
    
    const newPropRef = db.ref('rentkro/properties').push();
    await newPropRef.set({
      title: document.getElementById('prop-title').value,
      price: parseInt(document.getElementById('prop-price').value),
      location: document.getElementById('prop-location').value,
      image: imageUrl,
      beds: parseInt(document.getElementById('prop-beds').value),
      baths: parseInt(document.getElementById('prop-baths').value),
      desc: document.getElementById('prop-desc').value,
      landlordUid: currentUser.uid,
      landlordName: currentUser.name || currentUser.email,
      createdAt: Date.now()
    });
    
    e.target.reset();
    document.getElementById('upload-preview').style.display = 'none';
    document.getElementById('upload-icon').style.display = 'block';
    document.getElementById('upload-text').textContent = 'Tap to upload high-quality image';
    
    showToast("Premium Listing Published! 🎉");
    switchView('landlord-home', document.querySelectorAll('#nav-landlord .nav-item')[0]);
  } catch (err) {
    showToast("Upload failed: " + err.message);
  } finally {
    btn.disabled = false;
    btn.innerHTML = 'Publish Listing <i class="fas fa-paper-plane"></i>';
  }
}

// Membership
function upgradeMembership() {
  if (!currentUser || !currentUser.uid) return;
  db.ref(`rentkro/users/${currentUser.uid}`).update({ membership: 'premium' })
    .then(() => { showToast("Welcome to Gold Membership! 👑"); })
    .catch(() => { showToast("Upgrade failed."); });
}

function updateMembershipUI() {
  if (currentUser.membership === 'premium') {
    document.getElementById('plan-basic').classList.remove('current-plan');
    document.getElementById('plan-premium').classList.add('current-plan');
    const btn = document.querySelector('#plan-premium button');
    if(btn) btn.style.display = 'none';
    
    const banner = document.querySelector('.membership-banner');
    if(banner) banner.innerHTML = `<div class="banner-content"><h4>Gold Member <i class="fas fa-crown" style="color:#fbbf24;"></i></h4><p>Enjoying 10% off & priority access</p></div>`;
  }
}

// Utils
function showToast(msg) {
  const toast = document.getElementById('toast');
  document.getElementById('toast-msg').textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 3000);
}
