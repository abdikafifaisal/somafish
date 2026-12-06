/* Somafish admin: client-side interface. All authorization and validation happen on server. */
'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const isLogin = !!$('login-form');
  const money = value => new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(value)||0);
  const dateTime = value => value ? new Date(value).toLocaleString('en-GB',{dateStyle:'medium',timeStyle:'short'}) : '—';
  const el = (tag, text='', cls='') => { const n=document.createElement(tag); if(text!==null)n.textContent=String(text); if(cls)n.className=cls; return n; };
  const button=(label,handler,cls='outline-btn')=>{const b=el('button',label,cls);b.type='button';b.addEventListener('click',handler);return b;};
  const api = async (path,opts={}) => {
    const headers={...(opts.headers||{})}; if(!('Content-Type' in headers) && opts.body && !(opts.body instanceof FormData))headers['Content-Type']='application/json';
    if(!['GET','HEAD'].includes((opts.method||'GET').toUpperCase()) && csrf)headers['X-CSRF-Token']=csrf;
    let r;try {r=await fetch('/api/admin'+path,{credentials:'same-origin',cache:'no-store',...opts,headers});}catch {throw Error('Network error. Check your internet connection.');}
    let data={};try {data=await r.json();}catch{} if(r.status===401 && !isLogin){location.replace('/admin/login.html');throw Error('Session expired');}
    if(!r.ok)throw Error(data.error||`Request failed (${r.status})`);return data;
  };
  let csrf=null, activeTab='home', orderPage=1,orderPages=1,messagePage=1,messagePages=1, products=[], orders=[],messages=[], activeOrder=null, lastLatest=null,audioCtx=null,lastFocus=null;
  const notice=(text,error=false)=>{const n=$('global-notice'); if(!n)return;n.textContent=text;n.style.background=error?'#ffebee':'#e6f4fa';n.hidden=!text;};
  const state=(id,text)=>{const node=$(id); if(node)node.textContent=text;};
  if(isLogin){
    $('login-form').addEventListener('submit',async event=>{
      event.preventDefault();const form=event.currentTarget;const err=$('login-error');err.hidden=true;
      const username=$('username').value.trim(),password=$('password').value;
      if(!username||!password){err.textContent='Enter your username and password.';err.hidden=false;return;}
      const submit=form.querySelector('button[type=submit]');submit.disabled=true;
      try{await api('/login',{method:'POST',body:JSON.stringify({username,password})});location.replace('/admin');}
      catch(e){err.textContent=e.message;err.hidden=false;}finally{submit.disabled=false;}
    });return;
  }
  const safePhone=p=>String(p||'').replace(/\D/g,'');
  const whatsapp=(phone,message)=>{const number=safePhone(phone);if(!number)return notice('Customer phone number is missing.',true);window.open(`https://wa.me/${number}?text=${encodeURIComponent(message)}`,'_blank','noopener,noreferrer');};
  function playNewOrderSound(){try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();if(audioCtx.state==='suspended')return;const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type='sine';o.frequency.setValueAtTime(680,audioCtx.currentTime);o.frequency.exponentialRampToValueAtTime(920,audioCtx.currentTime+.15);g.gain.setValueAtTime(.001,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.1,audioCtx.currentTime+.02);g.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+.25);o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+.26);}catch{}}
  document.addEventListener('pointerdown',()=>{try{audioCtx=audioCtx||new (window.AudioContext||window.webkitAudioContext)();audioCtx.resume().catch(()=>{});}catch{}},{once:true});
  function selectTab(name){activeTab=name;for(const id of ['home','orders','products','messages']){$('tab-'+id).hidden=(name!==id);const b=document.querySelector(`[data-tab="${id}"]`);b.classList.toggle('active',name===id);if(name===id)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}$('page-title').textContent={home:'Overview',orders:'Orders',products:'Products',messages:'Messages'}[name];$('admin-nav').classList.remove('open');$('menu-btn').setAttribute('aria-expanded','false');refresh();}
  async function summary(){state('home-state','Loading overview...');try{const s=await api('/summary');$('metric-orders').textContent=s.ordersToday;$('metric-sales').textContent=money(s.salesToday);$('metric-waiting').textContent=s.waitingOrders;$('metric-messages').textContent=s.newMessages;state('home-state','Updates automatically every 30 seconds.');if(lastLatest && s.latestOrderId && s.latestOrderId!==lastLatest)playNewOrderSound();lastLatest=s.latestOrderId||lastLatest;$('refreshed-at').textContent='Updated '+new Date().toLocaleTimeString();}catch(e){state('home-state','Could not load overview: '+e.message);}}
  const cell=(row,value)=>row.appendChild(el('td',value));
  const badge=(value)=>el('span',String(value||'unknown').replace(/_/g,' '),'badge '+String(value||'').toLowerCase());
  async function loadOrders(){state('orders-state','Loading orders...');$('orders-body').replaceChildren();try{const f=new FormData($('order-filters')),qs=new URLSearchParams();for(const [k,v] of f)if(String(v).trim())qs.set(k,v);qs.set('page',orderPage);const data=await api('/orders?'+qs);orders=data.items||[];orderPages=data.pages||1;orderPage=data.page||1;$('orders-page').textContent=`Page ${orderPage} of ${orderPages}`;$('orders-prev').disabled=orderPage<=1;$('orders-next').disabled=orderPage>=orderPages;state('orders-state',orders.length?`${data.total} order(s) found`:'No orders match these filters.');for(const o of orders){const r=el('tr');cell(r,o.orderNumber||o._id);cell(r,dateTime(o.createdAt));cell(r,o.customerName||'—');cell(r,o.phone||'—');cell(r,money(o.total));const status=el('td');status.append(badge(o.status));r.append(status);const payment=el('td');payment.append(badge(o.paymentStatus));r.append(payment);const action=el('td');action.append(button('Details',()=>openOrder(o)));r.append(action);r.addEventListener('dblclick',()=>openOrder(o));$('orders-body').append(r);}}catch(e){state('orders-state','Error: '+e.message);}}
  const pair=(parent,title,value)=>{const dt=el('dt',title),dd=el('dd',value??'—');parent.append(dt,dd);};
  function openDrawer(){lastFocus=document.activeElement;$('drawer-overlay').hidden=false;$('detail-drawer').classList.add('open');$('detail-drawer').setAttribute('aria-hidden','false');document.body.style.overflow='hidden';$('drawer-close').focus();}
  function closeDrawer(){$('drawer-overlay').hidden=true;$('detail-drawer').classList.remove('open');$('detail-drawer').setAttribute('aria-hidden','true');document.body.style.overflow='';lastFocus?.focus();}
  function orderTotals(order) {
    const totals = [['Subtotal', order.subtotal]];
    if (order.taxPercent != null) totals.push([`Tax (${order.taxPercent}%)`, order.taxAmount]);
    totals.push(['Delivery', order.deliveryFee], ['Total', order.total]);
    return totals;
  }
  function openOrder(order){activeOrder=order;const area=$('drawer-content');area.replaceChildren();$('drawer-actions').replaceChildren();$('drawer-title').textContent=order.orderNumber||'Order';const dl=el('dl','','detail-list');for(const [k,v] of [['Customer',order.customerName],['Phone',order.phone],['Placed',dateTime(order.createdAt)],['Delivery area',order.deliveryArea],['Street / location',order.address],['Notes',order.notes],['Delivery time',order.deliveryTime]])pair(dl,k,v);area.append(dl,el('h3','Items'));for(const item of order.items||[]){const line=el('div',null,'order-line');line.append(el('span',`${item.name} × ${item.quantity} ${item.unit||''}`),el('strong',money(item.lineTotal??item.quantity*item.price)));area.append(line);}const totals=el('dl','','detail-list');for(const [label,value] of orderTotals(order))pair(totals,label,money(value));area.append(totals);
    const statusLabel=el('label','Order status');const status=el('select');for(const key of ['pending','confirmed','preparing','out_for_delivery','delivered','cancelled']){const opt=el('option',key.replace(/_/g,' '));opt.value=key;opt.selected=order.status===key;status.append(opt);}statusLabel.append(status);area.append(statusLabel);
    const paymentLabel=el('label','Payment status');const payment=el('select');for(const key of ['unpaid','paid']){const opt=el('option',key);opt.value=key;opt.selected=order.paymentStatus===key;payment.append(opt);}paymentLabel.append(payment);area.append(paymentLabel);
    const save=button('Save changes',async()=>{save.disabled=true;try{const updated=await api('/orders/'+encodeURIComponent(order._id),{method:'PATCH',body:JSON.stringify({status:status.value,paymentStatus:payment.value})});notice('Order updated.');closeDrawer();await Promise.all([loadOrders(),summary()]);}catch(e){notice(e.message,true);}finally{save.disabled=false;}},'primary-btn');
    $('drawer-actions').append(save,button('Reply on WhatsApp',()=>whatsapp(order.phone,`Hello, your order ${order.orderNumber||order._id} is ${status.value.replace(/_/g,' ')}, total ${money(order.total)}. Thank you for shopping with Somafish.`)),button('Print slip',()=>printSlip(order)));openDrawer();}
  async function printSlip(order) {
    const receipt = $('print-area');
    const header = el('header', null, 'receipt-header');
    const logo = el('img', null, 'receipt-logo-mark');
    logo.src = '/img/logo%20(3).png';
    logo.alt = '';
    logo.width = 76;
    logo.height = 76;
    const brand = el('div', null, 'receipt-logo');
    brand.append(logo, el('span', 'Somafish'));
    header.append(brand, el('h1', 'Order Receipt'));

    const details = el('dl', null, 'receipt-details');
    for (const [label, value] of [
      ['Order reference', order.orderNumber || order._id],
      ['Order date', dateTime(order.createdAt)],
      ['Customer', order.customerName],
      ['Contact phone', order.phone],
      ['Delivery address', [order.deliveryArea, order.address].filter(Boolean).join(', ')],
      ['Payment status', order.paymentStatus === 'paid' ? 'Paid' : 'Unpaid'],
      ['Notes', order.notes]
    ]) {
      if (label === 'Notes' && !value) continue;
      details.append(el('dt', label), el('dd', value || '?'));
    }

    const table = el('table', null, 'receipt-items');
    const headings = table.createTHead().insertRow();
    for (const label of ['Item', 'Quantity', 'Unit price', 'Amount']) {
      const cell = el('th', label);
      cell.scope = 'col';
      headings.append(cell);
    }
    const items = table.createTBody();
    for (const item of order.items || []) {
      const row = items.insertRow();
      row.append(el('td', item.name), el('td', [item.quantity, item.unit].filter(Boolean).join(' ')),
        el('td', money(item.price)), el('td', money(item.lineTotal ?? item.quantity * item.price)));
    }

    const totals = el('dl', null, 'receipt-totals');
    for (const [label, value] of orderTotals(order)) {
      totals.append(el('dt', label), el('dd', money(value)));
    }
    const footer = el('footer', 'Thank you for your order!', 'receipt-footer');
    receipt.replaceChildren(header, details, table, totals, footer);
    await logo.decode().catch(() => logo.remove());
    window.print();
  }
  const photo=(src,alt)=>{const img=el('img');img.alt=alt||'Product';if(src && /^\/(?!\/)[\w\-./%]+$/.test(src))img.src=src;else img.alt='No product image';return img;};
  async function loadProducts(){state('products-state','Loading products...');$('products-body').replaceChildren();try{const data=await api('/products');products=data.items||[];state('products-state',products.length?`${products.length} product(s)`:'No products yet. Add your first product.');for(const p of products){const r=el('tr');const pic=el('td');pic.append(photo(p.image,p.name));r.append(pic);cell(r,p.name);cell(r,p.category);const priceCell=el('td'),input=el('input');input.type='number';input.min='0';input.max='100000';input.step='.01';input.value=p.price;input.setAttribute('aria-label','Price for '+p.name);input.addEventListener('change',async()=>{const price=Number(input.value);if(!Number.isFinite(price)||price<0){notice('Invalid price',true);input.value=p.price;return;}input.disabled=true;try{await api('/products/'+p._id,{method:'PATCH',body:JSON.stringify({price})});p.price=price;notice('Price saved.');}catch(e){input.value=p.price;notice(e.message,true);}finally{input.disabled=false;}});priceCell.append(input);r.append(priceCell);cell(r,p.unit);const stockCell=el('td'),stock=el('input');stock.type='checkbox';stock.checked=!!p.inStock;stock.setAttribute('aria-label','In stock: '+p.name);stock.addEventListener('change',async()=>{stock.disabled=true;try{await api('/products/'+p._id,{method:'PATCH',body:JSON.stringify({inStock:stock.checked})});p.inStock=stock.checked;notice('Stock status saved.');}catch(e){stock.checked=!stock.checked;notice(e.message,true);}finally{stock.disabled=false;}});stockCell.append(stock);r.append(stockCell);const actions=el('td');actions.append(button('Edit',()=>editProduct(p)),document.createTextNode(' '),button('Delete',()=>deleteProduct(p),'outline-btn danger-btn'));r.append(actions);$('products-body').append(r);}}catch(e){state('products-state','Error: '+e.message);}}
  function editProduct(p=null){const f=$('product-form');f.reset();f.elements.id.value=p?._id||'';for(const key of ['name','category','price','unit','description'])f.elements[key].value=p?.[key]??(key==='unit'?'kg':'');f.elements.inStock.checked=p?.inStock??true;$('product-form-title').textContent=p?'Edit product':'Add product';$('product-form-error').hidden=true;$('product-dialog').showModal();}
  async function deleteProduct(p){if(!confirm(`Delete ${p.name}? This cannot be undone.`))return;try{await api('/products/'+p._id,{method:'DELETE'});notice('Product deleted.');loadProducts();}catch(e){notice(e.message,true);}}
  async function submitProduct(e){e.preventDefault();const f=e.currentTarget,fd=new FormData(f),id=fd.get('id'),file=fd.get('image');fd.delete('id');fd.set('inStock',String(f.elements.inStock.checked));if(!file||!file.size)fd.delete('image');if(file?.size>2*1024*1024){$('product-form-error').textContent='Image must be 2 MB or smaller.';$('product-form-error').hidden=false;return;}const btn=$('product-save');btn.disabled=true;try{await api(id?'/products/'+id:'/products',{method:id?'PATCH':'POST',body:fd});$('product-dialog').close();notice('Product saved.');loadProducts();}catch(err){$('product-form-error').textContent=err.message;$('product-form-error').hidden=false;}finally{btn.disabled=false;}}
  async function loadMessages(){state('messages-state','Loading messages...');$('messages-list').replaceChildren();try{const qs=new URLSearchParams({page:messagePage});if($('message-filter').value)qs.set('status',$('message-filter').value);const data=await api('/messages?'+qs);messages=data.items||[];messagePages=data.pages||1;messagePage=data.page||1;$('messages-page').textContent=`Page ${messagePage} of ${messagePages}`;$('messages-prev').disabled=messagePage<=1;$('messages-next').disabled=messagePage>=messagePages;state('messages-state',messages.length?`${data.total} message(s) found`:'No messages here.');for(const m of messages){const card=el('article',null,'message-card'),head=el('header'),title=el('div');title.append(el('h3',`${m.topic||'Enquiry'} · ${m.name||'Unknown'}`),el('p',`${dateTime(m.createdAt)} · ${m.phone||'No phone'}`,'muted'));head.append(title,badge(m.status));card.append(head,el('p',`Email: ${m.email||'—'} · Order: ${m.orderNumber||'—'}`,'muted'),el('p',m.message||'','message-body'));const actions=el('div',null,'actions');if(m.status!=='replied')actions.append(button('Mark as replied',async()=>{try{await api('/messages/'+m._id,{method:'PATCH',body:JSON.stringify({status:'replied'})});loadMessages();summary();}catch(e){notice(e.message,true);}},'primary-btn'));actions.append(button('Reply on WhatsApp',()=>whatsapp(m.phone,`Hello ${m.name||''}, thank you for contacting Somafish about ${m.topic||'your enquiry'}.`)));card.append(actions);$('messages-list').append(card);}}catch(e){state('messages-state','Error: '+e.message);}}
  async function refresh(){if(activeTab==='home')await summary();else if(activeTab==='orders')await loadOrders();else if(activeTab==='products')await loadProducts();else await loadMessages();}
  async function init(){try{const s=await api('/session');csrf=s.csrf;$('staff-name').textContent=s.username||'Admin';}catch(e){if(location.pathname!=='/admin/login.html')location.replace('/admin/login.html');return;}
    $('logout-btn').addEventListener('click',async()=>{try{await api('/logout',{method:'POST'});}finally{location.replace('/admin/login.html');}});
    for(const b of document.querySelectorAll('[data-tab]'))b.addEventListener('click',()=>selectTab(b.dataset.tab));$('menu-btn').addEventListener('click',()=>{const open=$('admin-nav').classList.toggle('open');$('menu-btn').setAttribute('aria-expanded',String(open));});$('refresh-btn').addEventListener('click',refresh);
    $('order-filters').addEventListener('submit',e=>{e.preventDefault();orderPage=1;loadOrders();});$('order-filters').addEventListener('reset',()=>setTimeout(()=>{orderPage=1;loadOrders();},0));$('orders-prev').addEventListener('click',()=>{orderPage--;loadOrders();});$('orders-next').addEventListener('click',()=>{orderPage++;loadOrders();});
    $('drawer-overlay').addEventListener('click',closeDrawer);$('drawer-close').addEventListener('click',closeDrawer);document.addEventListener('keydown',e=>{if(e.key==='Escape' && $('detail-drawer').classList.contains('open'))closeDrawer();if(e.key==='Tab' && $('detail-drawer').classList.contains('open')){const focusable=[...$('detail-drawer').querySelectorAll('button:not(:disabled),select:not(:disabled),a[href]')];const first=focusable[0],last=focusable.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}});
    $('add-product-btn').addEventListener('click',()=>editProduct());$('product-form').addEventListener('submit',submitProduct);$('product-cancel').addEventListener('click',()=>$('product-dialog').close());$('product-cancel-x').addEventListener('click',()=>$('product-dialog').close());$('message-filter').addEventListener('change',()=>{messagePage=1;loadMessages();});$('messages-prev').addEventListener('click',()=>{messagePage--;loadMessages();});$('messages-next').addEventListener('click',()=>{messagePage++;loadMessages();});
    await summary();setInterval(()=>{if(document.visibilityState==='visible'){summary();if(activeTab==='orders')loadOrders();if(activeTab==='messages')loadMessages();}},30000);
  }init();
})();
