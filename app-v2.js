(() => {
  const SUPABASE_URL = "https://siymmtkkasurzjzxcwxm.supabase.co";
  const SUPABASE_KEY = "sb_publishable_e0H_St5IBFuUCjhCtx0hHw_nv7nZk6N";
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  async function notifyRequestEmail(eventType,requestId,reference){
    try{const {data,error}=await sb.functions.invoke("yourstocks-email-notifications",{body:{event_type:eventType,request_id:requestId||undefined,reference:reference||undefined}});if(error)console.warn("Email notification could not be sent:",error.message);else if(data?.error)console.warn("Email notification:",data.error);return data;}
    catch(err){console.warn("Email notification failed:",err);return null;}
  }
  async function notifyDamageEmail(eventType,reportId,reference){
    try{const {data,error}=await sb.functions.invoke("yourstocks-email-notifications",{body:{event_type:eventType,report_id:reportId||undefined,reference:reference||undefined}});if(error)console.warn("Damage email notification could not be sent:",error.message);else if(data?.error)console.warn("Damage email notification:",data.error);return data;}
    catch(err){console.warn("Damage email notification failed:",err);return null;}
  }
  async function uploadDamageEvidence(file,reference){
    if(!file)return null;
    if(!["image/jpeg","image/png","image/webp"].includes(file.type))throw new Error("Use a JPG, PNG, or WEBP photo.");
    if(file.size>5*1024*1024)throw new Error("Damage photo must be 5 MB or smaller.");
    const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp"})[file.type];
    const path="damage-reports/"+reference+"/"+Date.now()+"."+ext;
    const {error}=await sb.storage.from("damage-evidence").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
    if(error)throw error;
    return path;
  }
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const state = p => p.maintenance_status === "Under Technical Repair" ? "Under Technical Repair" : Number(p.quantity) < 1 ? "Unavailable" : "Available";
  const photoUrl = p => p?.image_path ? sb.storage.from("item-photos").getPublicUrl(p.image_path).data.publicUrl : "";
  function photoMarkup(p,cls="item-thumb"){const url=photoUrl(p);return url?'<img class="'+cls+'" src="'+esc(url)+'" alt="'+esc(p.name)+'" loading="lazy">':'<span class="'+cls+' item-photo-empty">◇</span>';}
  async function uploadItemPhoto(file,departmentId,productId){
    if(!file)return null;
    if(!["image/jpeg","image/png","image/webp","image/gif"].includes(file.type))throw new Error("Use a JPG, PNG, WEBP, or GIF image.");
    if(file.size>5*1024*1024)throw new Error("Photo must be 5 MB or smaller.");
    const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif"})[file.type];
    const path=departmentId+"/"+productId+"-"+Date.now()+"."+ext;
    const {error}=await sb.storage.from("item-photos").upload(path,file,{cacheControl:"3600",upsert:false,contentType:file.type});
    if(error)throw error;
    return path;
  }
  async function removeItemPhoto(path){if(!path)return;const {error}=await sb.storage.from("item-photos").remove([path]);if(error)console.warn("Could not remove old item photo:",error.message);}
  function openItemProfile(id){
    const p=products.find(x=>x.id===id);if(!p)return;
    const url=photoUrl(p);
    $("itemProfileContent").innerHTML='<div class="item-profile-hero">'+(url?'<img src="'+esc(url)+'" alt="'+esc(p.name)+'">':'<div class="item-profile-placeholder">◇<small>No photo added</small></div>')+'<div><h2>'+esc(p.name)+'</h2><p>'+esc(p.sku)+'</p>'+statusBadge(state(p))+'</div></div><p class="item-profile-description">'+esc(p.description||"No description provided.")+'</p><div class="item-profile-grid">'+[["Category",p.category],["Department",p.department],["Location",p.location],["Quantity",p.quantity],["Condition",p.condition],["Availability",state(p)],["Serial Number",p.serial_number||"Not recorded"],["Maintenance",p.maintenance_status||"Normal"]].map(([k,v])=>'<div><small>'+esc(k)+'</small><b>'+esc(v??"—")+'</b></div>').join("")+'</div>'+(p.maintenance_note?'<p class="muted">Maintenance note: '+esc(p.maintenance_note)+'</p>':"")+'<div class="actions" style="margin-top:18px"><button type="button" class="secondary" id="profileClose">Close</button>'+(profile.role!=="staff"?'<button type="button" class="primary" id="profileEdit">Edit Item</button>':"")+'</div>';
    $("itemProfileModal").classList.add("open");
    $("profileClose").onclick=()=>$("itemProfileModal").classList.remove("open");
    if(profile.role!=="staff")$("profileEdit").onclick=()=>{$("itemProfileModal").classList.remove("open");edit(id);};
  }
  function statusBadge(value){
    const v=String(value||"").toLowerCase();
    const tone=(["available","resolved","returned","good","new"].includes(v))?"green":
      (["under technical repair","under review","pending","moderate","fair"].includes(v))?"yellow":
      (["unavailable","item unusable","damaged","critical","high","overdue","declined"].includes(v))?"red":
      (["low"].includes(v))?"yellow":"neutral";
    const colors={green:["#14532d","#bbf7d0","#22c55e"],yellow:["#713f12","#fef3c7","#eab308"],red:["#7f1d1d","#fee2e2","#ef4444"],neutral:["#334155","#e2e8f0","#94a3b8"]};
    const c=colors[tone];
    return '<span style="display:inline-flex;align-items:center;gap:6px;padding:4px 9px;border-radius:999px;background:'+c[0]+';color:'+c[1]+';border:1px solid '+c[2]+';font-size:12px;font-weight:700;white-space:nowrap"><span style="width:7px;height:7px;border-radius:50%;background:'+c[2]+'"></span>'+esc(value||"Unknown")+'</span>';
  }
  let products = [], categories = [], departments = [], departmentRecords = [], locations = [], locationRecords = [], requests = [], damageReports = [], stockMovements = [], requestLoadError = "", damageLoadError = "", profile = null, managedUsers = [], profileNameByEmail = new Map();
  const msg = (s, bad=false) => { const el=$("loginError"); if(el){el.textContent=s;el.style.color=bad?"#ff8f8f":"#69dca8";} };
  function showLogin(){
    $("loginGate").style.display="grid"; $("appShell").style.display="none";
    $("loginForm").innerHTML = '<div class="brand"><i>Y</i> YOURSTOCKS</div><h1>Sign in to YOURSTOCKS</h1><p>Use the email invitation from your System or Department Administrator.</p><label>Email address<input id="authEmail" type="email" autocomplete="email" required placeholder="name@example.com"></label><label>Password<input id="authPassword" type="password" autocomplete="current-password" required minlength="8" placeholder="Password"></label><button class="primary" type="submit">Sign in</button><small id="loginError" class="login-error"></small><small class="login-note">Public QR item pages do not require sign-in.</small>';
    $("loginForm").onsubmit=async e=>{e.preventDefault();const {error}=await sb.auth.signInWithPassword({email:$("authEmail").value.trim(),password:$("authPassword").value});if(error)msg(error.message,true);else await start();};

  }
  function showSetPassword(){
    $("loginGate").style.display="grid";$("appShell").style.display="none";
    $("loginForm").innerHTML='<div class="brand"><i>Y</i> YOURSTOCKS</div><h1>Set your password</h1><p>Create a password for your invited department account.</p><label>New password<input id="newAccountPassword" type="password" minlength="8" autocomplete="new-password" required placeholder="At least 8 characters"></label><label>Confirm password<input id="confirmAccountPassword" type="password" minlength="8" autocomplete="new-password" required placeholder="Re-enter password"></label><button class="primary" type="submit">Save password and continue</button><small id="loginError" class="login-error"></small>';
    $("loginForm").onsubmit=async e=>{
      e.preventDefault();
      const password=$("newAccountPassword").value;
      if(password!==$("confirmAccountPassword").value)return msg("The passwords do not match.",true);
      const {error}=await sb.auth.updateUser({password});
      if(error)return msg(error.message,true);
      history.replaceState(null,"",location.pathname);
      await start();
    };
  }
  async function loadData(){
    const [p,c,d,l,q,m,dr]=await Promise.all([
      sb.from("inventory_products").select("*").order("created_at",{ascending:false}),
      sb.from("inventory_categories").select("name").order("name"),
      sb.from("inventory_departments").select("id,name").order("name"),
      sb.from("inventory_locations").select("*").order("name"),
      sb.from("inventory_requests").select("*").order("submitted_at",{ascending:false}),
      sb.from("inventory_stock_movements").select("*,inventory_products(name,sku),inventory_departments(name)").order("created_at",{ascending:false}).limit(500),
      sb.from("inventory_damage_reports").select("*").order("submitted_at",{ascending:false})
    ]);
    for(const r of [p,c,d,l,q,m,dr])if(r.error)throw r.error;
    products=p.data||[];requests=q.data||[];damageReports=dr.data||[];stockMovements=m.data||[];requestLoadError=q.error?.message||"";damageLoadError=dr.error?.message||"";categories=[...new Set(["Electronics","Equipment","Assets","Furniture","Supplies","Vehicles","Tools","Office Supplies","Appliances",...(c.data||[]).map(x=>x.name)])];departmentRecords=d.data||[];departments=departmentRecords.map(x=>x.name);locationRecords=l.data||[];locations=locationRecords.map(x=>x.name);
  }
  document.addEventListener("click",e=>{
    const approve=e.target.closest("[data-approve-request]");
    const decline=e.target.closest("[data-decline-request]");
    const checkout=e.target.closest("[data-checkout-request]");
    const returned=e.target.closest("[data-return-request]");
    const damage=e.target.closest("[data-damage-status]");
    const deleteDamage=e.target.closest("[data-delete-damage]");
    const deleteCheckout=e.target.closest("[data-delete-checkout]");
    const deleteMovement=e.target.closest("[data-delete-movement]");
    const button=approve||decline||checkout||returned||damage||deleteDamage||deleteCheckout||deleteMovement;
    if(!button)return;
    e.preventDefault();button.disabled=true;
    const task=approve?approveRequest(approve.dataset.approveRequest)
      :decline?declineRequest(decline.dataset.declineRequest)
      :checkout?checkoutApprovedRequest(checkout.dataset.checkoutRequest)
      :returned?returnCheckedOutItem(returned.dataset.returnRequest)
      :damage?updateDamageReport(damage.dataset.reportId,damage.dataset.damageStatus)
      :deleteDamage?deleteDamageReport(deleteDamage.dataset.deleteDamage)
      :deleteCheckout?deleteCheckoutLogEntry(deleteCheckout.dataset.deleteCheckout)
      :deleteStockMovement(deleteMovement.dataset.deleteMovement);
    Promise.resolve(task).catch(err=>msg(err.message||"Action failed.",true)).finally(()=>{button.disabled=false;});
  });

  async function start(){
    const {data:{user}}=await sb.auth.getUser();if(!user)return showLogin();
    const {data,error}=await sb.from("inventory_profiles").select("role,department_id,display_name,profile_title,email,notification_email,notify_new_requests,notify_request_updates").eq("user_id",user.id).maybeSingle();
    if(error||!data||!["system_admin","department_admin","staff"].includes(data.role)){await sb.auth.signOut();showLogin();msg("This account is not assigned to a department. Contact your System Administrator.",true);return;}
    profile=data; $("loginGate").style.display="none";$("appShell").style.display="";
    const roleLabel=data.role==="system_admin"?"System Administrator":data.role==="department_admin"?"Department Administrator":"Staff";
    const ownDeptLabel=departmentRecords.find(d=>d.id===data.department_id)?.name||"Student Life";
    const displayName=data.display_name||"Set up your profile";
    document.querySelector(".profile").innerHTML='<button type="button" id="openMyProfile" class="profile-open"><span class="profile-avatar">'+esc((data.display_name||"U").trim().split(/\s+/).map(x=>x[0]).join("").slice(0,2).toUpperCase())+'</span><span class="profile-copy"><b>'+esc(displayName)+'</b><small>'+esc(roleLabel)+' · '+esc(ownDeptLabel)+'</small><em>My Profile ↗</em></span></button>';
    $("openMyProfile").onclick=openMyProfile;
    document.querySelectorAll("[data-system-only]").forEach(el=>el.style.display=data.role==="system_admin"?"":"none");
    document.querySelectorAll("[data-manager-only]").forEach(el=>el.style.display=data.role==="staff"?"none":"");
    document.querySelectorAll('[data-page="stockin"],[data-page="stockout"]').forEach(el=>el.style.display=data.role==="staff"?"none":"");
    await loadData();
    const currentDept=departmentRecords.find(d=>d.id===profile.department_id)?.name||"Student Life";
    const currentRole=profile.role==="system_admin"?"System Administrator":profile.role==="department_admin"?"Department Administrator":"Staff";
    document.querySelector(".profile").innerHTML='<button type="button" id="openMyProfile" class="profile-open"><span class="profile-avatar">'+esc((profile.display_name||"U").trim().split(/\s+/).map(x=>x[0]).join("").slice(0,2).toUpperCase())+'</span><span class="profile-copy"><b>'+esc(profile.display_name||"Set up your profile")+'</b><small>'+esc(currentRole)+' · '+esc(currentDept)+'</small><em>My Profile ↗</em></span></button>';
    $("openMyProfile").onclick=openMyProfile;
    const ownDept=departmentRecords.find(d=>d.id===profile.department_id);
    const deptField=$("department");
    if(deptField&&profile.role==="department_admin"){deptField.value=ownDept?.name||"";deptField.readOnly=true;}
    if(profile.role!=="staff")await loadAdminManagement();
    render();
    await handleEmailAction();
  }

  async function handleEmailAction(){
    const params=new URLSearchParams(location.search);
    const action=params.get("emailAction"),id=params.get("requestId");
    if(!action&&!id)return;
    history.replaceState(null,"",location.pathname);
    if(!id||!["approve","decline","checkout"].includes(action))return;
    if(profile.role==="staff"){alert("Administrator access is required to process this request.");return;}
    const request=requests.find(r=>String(r.id)===String(id));
    if(!request){alert("This request is unavailable in your department or may have already been removed.");return;}
    document.querySelector('[data-page="requests"]')?.click();
    if(action==="approve")await approveRequest(id);
    else if(action==="decline")await declineRequest(id);
    else {
      if(String(request.status)!=="Approved"){alert("This request must be approved before checkout can be recorded.");return;}
      await checkoutApprovedRequest(id);
    }
  }

  async function openMyProfile(){
    const {data:{user}}=await sb.auth.getUser(); if(!user)return;
    $("profileName").value=profile.display_name||"";
    $("profileTitle").value=profile.profile_title||"";
    $("profileDepartment").value=departmentRecords.find(d=>d.id===profile.department_id)?.name||"System-wide";
    $("profileRole").value=profile.role.replaceAll("_"," ");
    $("notificationEmail").value=profile.notification_email||profile.email||"";
    $("notifyNewRequests").checked=profile.notify_new_requests!==false;
    $("notifyRequestUpdates").checked=profile.notify_request_updates!==false;
    $("profileModal").classList.add("open");
  }
  const profileForm=$("profileForm");
  if(profileForm)profileForm.onsubmit=async e=>{
    e.preventDefault(); const save=$("saveProfile"); save.disabled=true; save.textContent="Saving…";
    try{
      const {data:{user}}=await sb.auth.getUser();
      const notificationEmail=$("notificationEmail").value.trim().toLowerCase();
      if(notificationEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(notificationEmail))throw new Error("Enter a valid notification email address.");
      const {data,error}=await sb.from("inventory_profiles").update({display_name:$("profileName").value.trim(),profile_title:$("profileTitle").value.trim(),notification_email:notificationEmail||null,notify_new_requests:$("notifyNewRequests").checked,notify_request_updates:$("notifyRequestUpdates").checked}).eq("user_id",user.id).select("role,department_id,display_name,profile_title,email,notification_email,notify_new_requests,notify_request_updates").single();
      if(error)throw error; profile=data;
      const dept=departmentRecords.find(d=>d.id===data.department_id)?.name||"Student Life";
      const role=data.role==="system_admin"?"System Administrator":data.role==="department_admin"?"Department Administrator":"Staff";
      document.querySelector(".profile").innerHTML='<button type="button" id="openMyProfile" class="profile-open"><span class="profile-avatar">'+esc((data.display_name||"U").trim().split(/\s+/).map(x=>x[0]).join("").slice(0,2).toUpperCase())+'</span><span class="profile-copy"><b>'+esc(data.display_name||"Set up your profile")+'</b><small>'+esc(role)+' · '+esc(dept)+'</small><em>My Profile ↗</em></span></button>';
      $("openMyProfile").onclick=openMyProfile; $("profileModal").classList.remove("open");
      if(profile.role!=="staff")await loadAdminManagement(); alert("Profile saved.");
    }catch(err){alert("Could not save profile: "+err.message);}
    finally{save.disabled=false;save.textContent="Save Profile";}
  };
  async function managementCall(payload){
    const {data,error}=await sb.functions.invoke("manage-department-users",{body:payload});
    if(error)throw new Error(data?.error||error.message||"Management request failed.");
    if(data?.error)throw new Error(data.error);
    return data;
  }
  async function loadAdminManagement(){
    const result=await managementCall({action:"list"});
    managedUsers=result.users||[];
    departmentRecords=result.departments||departmentRecords;
    departments=departmentRecords.map(d=>d.name);
    const deptRows=$("departmentRows");
    if(deptRows)deptRows.innerHTML=departmentRecords.map(d=>'<div class="catline"><span>'+esc(d.name)+'</span><small>'+esc(d.id)+'</small></div>').join("")||'<p>No departments created.</p>';
    const userRows=$("userRows");
    if(userRows){
      const ids=managedUsers.map(u=>u.user_id).filter(Boolean);
      const {data:profiles}=ids.length?await sb.from("inventory_profiles").select("user_id,display_name").in("user_id",ids):{data:[]};
      const profileMap=new Map((profiles||[]).map(p=>[p.user_id,p]));
      profileNameByEmail=new Map(managedUsers.map(u=>[String(u.email||"").toLowerCase(),profileMap.get(u.user_id)?.display_name||"Administrator"]).filter(([email])=>email));
      userRows.innerHTML=managedUsers.map(u=>'<tr><td>'+esc(profileMap.get(u.user_id)?.display_name||"Profile not set")+'</td><td>'+esc(u.inventory_departments?.name||"System-wide")+'</td><td>'+esc(u.role.replaceAll("_"," "))+'</td></tr>').join("")||'<tr><td colspan="3">No user accounts found.</td></tr>';
    }
    const deptSelect=$("inviteDepartment");
    if(deptSelect)deptSelect.innerHTML=departmentRecords.map(d=>'<option value="'+esc(d.id)+'">'+esc(d.name)+'</option>').join("");
    if(profile.role==="department_admin"){
      const roleSelect=$("inviteRole");if(roleSelect)roleSelect.innerHTML='<option value="staff">Staff</option>';
      const deptWrap=$("inviteDepartmentWrap");if(deptWrap)deptWrap.style.display="none";
      if(deptSelect)deptSelect.value=profile.department_id;
    }
  }
  const inviteForm=$("inviteUserForm");
  if(inviteForm)inviteForm.onsubmit=async e=>{
    e.preventDefault();
    try{
      const payload={action:"invite_user",email:$("inviteEmail").value.trim(),role:$("inviteRole").value,department_id:profile.role==="department_admin"?profile.department_id:$("inviteDepartment").value};
      const result=await managementCall(payload);
      inviteForm.reset();await loadAdminManagement();
      alert("Invitation sent to "+result.invited.email+". They can set their password from the invitation email.");
    }catch(err){alert("Could not invite user: "+err.message);}
  };
  const departmentForm=$("departmentForm");
  if(departmentForm)departmentForm.onsubmit=async e=>{
    e.preventDefault();
    try{
      const result=await managementCall({action:"create_department",name:$("newDepartmentName").value.trim(),admin_email:$("newDepartmentAdminEmail").value.trim()});
      departmentForm.reset();await loadAdminManagement();
      alert(result.warning||("Department created: "+result.department.name+(result.invitation?" · Invitation sent to "+result.invitation.email:"")));
    }catch(err){alert("Could not create department: "+err.message);}
  };

  function appendResponsibilityAgreement(notes,signature){
    const acceptedAt=new Date().toISOString();
    return [String(notes||"").trim(),"[RESPONSIBILITY AGREEMENT ACCEPTED]","Handwritten signature: "+String(signature||"").trim(),"Acknowledged at: "+acceptedAt].filter(Boolean).join("\n");
  }
  function responsibilityAgreementSummary(notes){
    const match=String(notes||"").match(/\[RESPONSIBILITY AGREEMENT ACCEPTED\]\s*[\r\n]+Handwritten signature:\s*([^\r\n]+)[\r\n]+Acknowledged at:\s*([^\r\n]+)/i);
    if(!match)return "";
    const when=new Date(match[2]);
    return "Agreement acknowledged · "+(Number.isNaN(when.getTime())?match[2]:when.toLocaleString());
  }
  function responsibilitySignatureImage(notes){
    const match=String(notes||"").match(/Handwritten signature:\s*(data:image\/png;base64,[A-Za-z0-9+/=]+)/i);
    return match?'<br><img src="'+match[1]+'" alt="Requester handwritten signature" style="display:block;width:150px;height:42px;object-fit:contain;background:#fff;border:1px solid #d5dfeb;border-radius:5px;margin-top:5px">':"";
  }
  function initSignaturePad(form){
    const canvas=form.querySelector("canvas[data-signature-pad]");
    const hidden=form.querySelector('input[name="electronic_signature"]');
    const clear=form.querySelector("[data-clear-signature]");
    if(!canvas||!hidden)return;
    const ctx=canvas.getContext("2d");
    let drawing=false,hasInk=false;
    ctx.lineWidth=2.6;ctx.lineCap="round";ctx.lineJoin="round";ctx.strokeStyle="#172b46";
    function point(e){
      const rect=canvas.getBoundingClientRect();
      return {x:(e.clientX-rect.left)*(canvas.width/rect.width),y:(e.clientY-rect.top)*(canvas.height/rect.height)};
    }
    canvas.addEventListener("pointerdown",e=>{
      e.preventDefault();drawing=true;canvas.setPointerCapture(e.pointerId);
      const p=point(e);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+0.1,p.y+0.1);ctx.stroke();hasInk=true;
    });
    canvas.addEventListener("pointermove",e=>{
      if(!drawing)return;e.preventDefault();const p=point(e);ctx.lineTo(p.x,p.y);ctx.stroke();
    });
    function finish(e){
      if(!drawing)return;drawing=false;
      hidden.value=hasInk?canvas.toDataURL("image/png"):"";
    }
    canvas.addEventListener("pointerup",finish);
    canvas.addEventListener("pointercancel",finish);
    canvas.addEventListener("lostpointercapture",finish);
    if(clear)clear.addEventListener("click",()=>{
      ctx.clearRect(0,0,canvas.width,canvas.height);hasInk=false;hidden.value="";
    });
  }
  function actorDisplayName(value){const key=String(value||"").trim().toLowerCase();if(!key)return "—";if(profile?.email&&key===String(profile.email).toLowerCase())return profile.display_name||"Administrator";return profileNameByEmail.get(key)||"Administrator";}
  function reportProducts(){
    return products.filter(p=>
      (!$("reportDepartment")?.value||p.department_id===$("reportDepartment").value) &&
      (!$("reportLocation")?.value||String(p.location||"") === $("reportLocation").value) &&
      (!$("reportCategory")?.value||String(p.category||"") === $("reportCategory").value)
    );
  }
  function reportCsv(){
    const rows=reportProducts();
    const headers=["Product","SKU","Category","Department","Location","Asset Records","Quantity","Unit Cost","Total Value","Condition","Status"];
    const values=rows.map(p=>[p.name,p.sku,p.category,p.department,p.location,1,p.quantity,p.unit_cost,Number(p.unit_cost||0)*Number(p.quantity||0),p.condition,state(p)]);
    const csv=[headers,...values].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\\r\\n");
    const a=document.createElement("a");const url=URL.createObjectURL(new Blob(["\\uFEFF",csv],{type:"text/csv;charset=utf-8"}));a.href=url;a.download="YOURSTOCKS-Inventory-Report-"+new Date().toISOString().slice(0,10)+".csv";a.click();URL.revokeObjectURL(url);
  }
  function printInventoryReport(){
    const rows=reportProducts();
    const escCell=v=>esc(v);
    const body=rows.map(p=>"<tr><td>"+escCell(p.name)+"</td><td>"+escCell(p.sku)+"</td><td>"+escCell(p.category)+"</td><td>"+escCell(p.department)+"</td><td>"+escCell(p.location)+"</td><td>"+Number(p.quantity||0)+"</td><td>"+escCell(p.condition)+"</td><td>"+new Intl.NumberFormat(undefined,{style:"currency",currency:"USD"}).format(Number(p.unit_cost||0)*Number(p.quantity||0))+"</td></tr>").join("");
    const w=window.open("","_blank");if(!w)return alert("Please allow pop-ups to print the inventory report.");
    w.document.write('<!doctype html><html><head><title>YOURSTOCKS Inventory Report</title><style>body{font:12px Arial;margin:24px;color:#111}h1{font-size:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:7px;text-align:left}th{background:#eee}@media print{body{margin:12mm}}</style></head><body><h1>YOURSTOCKS · Inventory Report</h1><p>Generated: '+new Date().toLocaleString()+' · Records: '+rows.length+'</p><table><thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>Department</th><th>Location</th><th>Qty</th><th>Condition</th><th>Total Value</th></tr></thead><tbody>'+(body||'<tr><td colspan="8">No inventory records match these filters.</td></tr>')+'</tbody></table><script>window.onload=()=>window.print();<\\/script></body></html>');w.document.close();
  }
  function renderInventoryReport(){
    const deptSelect=$("reportDepartment"),locSelect=$("reportLocation"),catSelect=$("reportCategory");
    if(!deptSelect||!locSelect||!catSelect)return;
    const keep=[deptSelect.value,locSelect.value,catSelect.value];
    const visibleDepartments=[...new Map(products.map(p=>[p.department_id||p.department,{id:p.department_id||p.department,name:p.department||"Unassigned"}])).values()].sort((a,b)=>a.name.localeCompare(b.name));
    const visibleLocations=[...new Set(products.map(p=>String(p.location||"Unassigned")))].sort();
    const visibleCategories=[...new Set(products.map(p=>String(p.category||"Uncategorized")))].sort();
    deptSelect.innerHTML='<option value="">All departments</option>'+visibleDepartments.map(d=>'<option value="'+esc(d.id)+'">'+esc(d.name)+'</option>').join("");
    locSelect.innerHTML='<option value="">All locations</option>'+visibleLocations.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join("");
    catSelect.innerHTML='<option value="">All categories</option>'+visibleCategories.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join("");    if(visibleDepartments.some(d=>String(d.id)===keep[0]))deptSelect.value=keep[0];
    if(visibleLocations.includes(keep[1]))locSelect.value=keep[1];
    if(visibleCategories.includes(keep[2]))catSelect.value=keep[2];
    const rows=reportProducts(), count=rows.length, qty=rows.reduce((n,p)=>n+Number(p.quantity||0),0), value=rows.reduce((n,p)=>n+Number(p.unit_cost||0)*Number(p.quantity||0),0);
    const money=n=>new Intl.NumberFormat(undefined,{style:"currency",currency:"USD"}).format(n);
    const groups=(key,seeds=[])=>{const map=new Map();seeds.forEach(name=>map.set(String(name),{name:String(name),assets:0,qty:0,value:0}));rows.forEach(p=>{const k=String(p[key]||"Unassigned");const x=map.get(k)||{name:k,assets:0,qty:0,value:0};x.assets++;x.qty+=Number(p.quantity||0);x.value+=Number(p.unit_cost||0)*Number(p.quantity||0);map.set(k,x);});return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name));};
    const byDept=groups("department",departmentRecords.map(d=>d.name)),byLocation=groups("location",locations),byCategory=groups("category",categories);
    const table=(items,first)=>'<div class="tablewrap"><table><thead><tr><th>'+first+'</th><th>Separate Assets</th><th>Total Quantity</th><th>Inventory Value</th></tr></thead><tbody>'+(items.map(x=>'<tr><td>'+esc(x.name)+'</td><td>'+x.assets+'</td><td>'+x.qty+'</td><td>'+money(x.value)+'</td></tr>').join("")||'<tr><td colspan="4">No matching records.</td></tr>')+'</tbody></table></div>';
    $("summary").innerHTML='<div class="stats report-stats"><article><label>Separate Assets</label><strong>'+count+'</strong><small>Matching product records</small></article><article><label>Total Quantity</label><strong>'+qty+'</strong><small>Units currently recorded</small></article><article><label>Inventory Value</label><strong>'+money(value)+'</strong><small>Quantity × unit cost</small></article><article><label>Categories</label><strong>'+byCategory.length+'</strong><small>Categories represented</small></article></div><div class="report-grid"><article class="panel"><h3>By Department</h3>'+table(byDept,"Department")+'</article><article class="panel"><h3>By Location</h3>'+table(byLocation,"Location")+'</article><article class="panel"><h3>By Category</h3>'+table(byCategory,"Category")+'</article></div><article class="panel report-products"><h3>Product-by-Product Summary</h3><p>Each row is one separately tracked asset. Filter above to narrow the report.</p><div class="tablewrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>Department</th><th>Location</th><th>Qty</th><th>Condition</th><th>Total Value</th></tr></thead><tbody>'+(rows.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+esc(p.sku)+'</td><td>'+esc(p.category)+'</td><td>'+esc(p.department)+'</td><td>'+esc(p.location)+'</td><td>'+Number(p.quantity||0)+'</td><td>'+esc(p.condition)+'</td><td>'+money(Number(p.unit_cost||0)*Number(p.quantity||0))+'</td></tr>').join("")||'<tr><td colspan="8">No matching inventory records.</td></tr>')+'</tbody></table></div></article>';
  }
  ["reportDepartment","reportLocation","reportCategory"].forEach(id=>{const el=$(id);if(el)el.addEventListener("change",renderInventoryReport);});
  $("exportReportCsv").onclick=reportCsv;
  $("printInventoryReport").onclick=printInventoryReport;
  function render(){
    // Category dashboard: current on-hand units plus active checked-out units.
    const checkedOut=requests.filter(r=>String(r.status)==="Checked Out");
    const categoryStats=new Map();
    const getCategoryStat=name=>{const key=name||"Uncategorized";if(!categoryStats.has(key))categoryStats.set(key,{available:0,repair:0,borrowed:0,unavailableRecords:0,total:0});return categoryStats.get(key);};
    let availableUnits=0,repairUnits=0,borrowedUnits=checkedOut.length,unavailableRecords=0;
    products.forEach(p=>{
      const s=getCategoryStat(p.category);
      const qty=Math.max(0,Number(p.quantity)||0);
      const repairing=p.maintenance_status==="Under Technical Repair"||String(p.condition||"").toLowerCase()==="damaged";
      if(qty===0){s.unavailableRecords++;unavailableRecords++;}
      else if(repairing){s.repair+=qty;repairUnits+=qty;}
      else{s.available+=qty;availableUnits+=qty;}
    });
    checkedOut.forEach(r=>{
      const product=products.find(p=>String(p.id)===String(r.product_id)||String(p.sku)===String(r.sku));
      getCategoryStat(product?.category||"Uncategorized").borrowed++;
    });
    const chartRows=[...categoryStats.entries()].map(([name,s])=>{s.total=s.available+s.repair+s.borrowed;return {name,...s};}).sort((x,y)=>y.total-x.total||x.name.localeCompare(y.name));
    const trackedUnits=availableUnits+repairUnits+borrowedUnits;
    $("categoryStatusSummary").innerHTML=[["Total tracked units",trackedUnits],["Available",availableUnits],["Damaged / Repair",repairUnits],["Borrowed / In Use",borrowedUnits],["Unavailable records",unavailableRecords]].map(([label,value])=>'<div class="category-summary-tile"><small>'+label+'</small><strong>'+Number(value).toLocaleString()+'</strong></div>').join("");
    const chartRoot=$("categoryStatusChart");
    if(chartRoot){
      const maxTotal=Math.max(1,...chartRows.map(r=>r.total));
      chartRoot.innerHTML=chartRows.length?chartRows.map(r=>{
        const scale=value=>(value/maxTotal*100).toFixed(2)+"%";
        return '<div class="category-bar-row"><div class="category-bar-name">'+esc(r.name)+'</div><div class="category-bar-track" title="Available: '+r.available+' · Damaged / Repair: '+r.repair+' · Borrowed / In Use: '+r.borrowed+'"><span class="category-bar-segment available" style="width:'+scale(r.available)+'"></span><span class="category-bar-segment repair" style="width:'+scale(r.repair)+'"></span><span class="category-bar-segment borrowed" style="width:'+scale(r.borrowed)+'"></span></div><div class="category-bar-total">'+r.total.toLocaleString()+'</div><div class="category-bar-detail">Available '+r.available+' · Repair '+r.repair+' · Borrowed '+r.borrowed+' · Unavailable records '+r.unavailableRecords+'</div></div>';
      }).join(""):'<div class="category-chart-empty">No category inventory has been registered yet.</div>';
    }
    $("categoryChartUpdated").textContent="Based on current inventory and active checkouts";
    $("total").textContent=products.length;
    $("value").textContent=new Intl.NumberFormat(undefined,{style:"currency",currency:"USD"}).format(products.reduce((a,p)=>a+Number(p.unit_cost||0)*Number(p.quantity||0),0));
    const unitsIn=stockMovements.filter(t=>t.movement_type==="stock_in").reduce((n,t)=>n+Number(t.quantity||0),0),unitsOut=stockMovements.filter(t=>t.movement_type==="stock_out").reduce((n,t)=>n+Number(t.quantity||0),0);$("movementTotal").textContent=(unitsIn+unitsOut).toLocaleString();$("movementBreakdown").textContent="In "+unitsIn.toLocaleString()+" units · Out "+unitsOut.toLocaleString()+" units";
    const summaryRoot=$("requestCheckoutSummary"),summaryCounts=$("requestCheckoutCounts");
    if(summaryRoot&&summaryCounts){
      const pendingCount=requests.filter(r=>String(r.status)==="Pending").length;
      const approvedCount=requests.filter(r=>String(r.status)==="Approved").length;
      const checkedOutCount=requests.filter(r=>String(r.status)==="Checked Out").length;
      const returnedCount=requests.filter(r=>String(r.status)==="Returned").length;
      summaryCounts.innerHTML=[["Pending",pendingCount],["Approved",approvedCount],["Checked out",checkedOutCount],["Returned",returnedCount]].map(([label,count])=>'<div><small>'+label+'</small><b>'+count+'</b></div>').join("");
      const recent=requests.filter(r=>["Pending","Approved","Checked Out","Returned"].includes(String(r.status))).sort((a,b)=>new Date(b.checked_out_at||b.submitted_at||b.created_at||0)-new Date(a.checked_out_at||a.submitted_at||a.created_at||0)).slice(0,6);
      summaryRoot.innerHTML=requestLoadError?'<p class="muted">Request activity could not be loaded: '+esc(requestLoadError)+'</p>':recent.map(r=>{
        const status=String(r.status||"Pending");
        const stamp=r.checked_out_at||r.submitted_at||r.created_at;
        const dateLabel=stamp?new Date(stamp).toLocaleDateString():"Date unavailable";
        return '<div class="request-checkout-row"><div class="request-checkout-main"><b>'+esc(r.requester_name||"Requester not recorded")+'</b><span>'+esc(r.item_name||"Item details unavailable")+' · '+esc(r.sku||"No SKU")+' · Qty '+esc(r.quantity||1)+'</span><small>'+esc(r.department||"Department not recorded")+' · '+dateLabel+'</small></div><div class="request-checkout-status">'+statusBadge(status)+'</div></div>';
      }).join("")||'<p class="muted">No requests or checkouts have been recorded yet.</p>';
    }
    $("openRequestsSummary")?.addEventListener("click",()=>document.querySelector('[data-page="requests"]')?.click());
    $("low").innerHTML=products.filter(p=>Number(p.quantity)<=Number(p.reorder_level)).map(p=>'<tr><td><button type="button" class="item-name-link" data-view="'+p.id+'">'+photoMarkup(p)+'<span>'+esc(p.name)+'</span></button></td><td>'+esc(p.sku)+'</td><td>'+esc(p.location)+'</td><td>'+p.quantity+'</td><td>'+statusBadge(state(p))+'</td></tr>').join("")||'<tr><td colspan="5">No low-stock items.</td></tr>';
    const canManage=profile.role!=="staff";
    const selectedCategory=window.__yourstocksCategoryFilter||"";
    const visibleProducts=products.filter(p=>!selectedCategory||String(p.category||"")===selectedCategory);
    $("rows").innerHTML=visibleProducts.map(p=>'<tr><td><button type="button" class="item-name-link" data-view="'+p.id+'">'+photoMarkup(p)+'<span>'+esc(p.name)+'</span></button></td><td>'+esc(p.sku)+'</td><td>'+esc(p.category)+'</td><td>'+esc(p.department)+'</td><td>'+esc(p.location)+'</td><td>'+p.quantity+'</td><td>'+statusBadge(state(p))+'</td><td><button class="link" data-qr="'+p.id+'">QR</button></td><td>'+(canManage?'<button class="link" data-edit="'+p.id+'">Edit</button> <button class="link" data-delete="'+p.id+'" style="color:#ff7777">Delete</button>':'View only')+'</td></tr>').join("")||'<tr><td colspan="9">No items in this category.</td></tr>';
    const filterNotice=$("categoryFilterNotice");if(filterNotice){filterNotice.style.display=selectedCategory?"block":"none";filterNotice.innerHTML=selectedCategory?'Showing <b>'+esc(selectedCategory)+'</b> items · <button type="button" class="link" id="clearCategoryFilter">Show all products</button>':"";}
    const groupedRoot=$("departmentCategoryGroups");
    if(groupedRoot){
      const deptNames=[...new Set([
        ...departmentRecords.map(d=>d.name).filter(Boolean),
        ...departments.filter(Boolean),
        ...products.map(p=>p.department||"Unassigned")
      ])].sort((x,y)=>String(x).localeCompare(String(y)));
      groupedRoot.innerHTML=deptNames.map(dept=>{
        const deptProducts=products.filter(p=>(p.department||"Unassigned")===dept);
        if(!deptProducts.length) return "";
        const categoryNames=[...new Set(deptProducts.map(p=>p.category||"Uncategorized"))].sort((x,y)=>String(x).localeCompare(String(y)));
        const categorySections=categoryNames.map(category=>{
          const items=deptProducts.filter(p=>(p.category||"Uncategorized")===category).sort((x,y)=>String(x.sku||x.name).localeCompare(String(y.sku||y.name)));
          if(!items.length) return "";
          const availableCount=items.filter(p=>state(p)==="Available").length;
          const repairCount=items.filter(p=>state(p)==="Under Technical Repair").length;
          const unavailableCount=items.filter(p=>state(p)==="Unavailable").length;
          return '<details class="panel" style="margin:10px 0;padding:0;overflow:hidden;background:rgba(148,163,184,.045)"><summary style="cursor:pointer;list-style:none;padding:14px 16px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><span style="font-weight:700">▸ '+esc(category)+' <small class="muted" style="font-weight:400">('+items.length+' items)</small></span><span style="display:flex;gap:7px;flex-wrap:wrap;align-items:center">'+statusBadge('Available: '+availableCount)+statusBadge('Under Repair: '+repairCount)+statusBadge('Unavailable: '+unavailableCount)+'</span></summary><div class="tablewrap" style="padding:0 12px 12px"><table><thead><tr><th>Item / SKU</th><th>Location</th><th>Quantity</th><th>Condition</th><th>Availability</th></tr></thead><tbody>'+items.map(p=>'<tr><td><button type="button" class="item-name-link" data-view="'+p.id+'">'+photoMarkup(p)+'<span><b>'+esc(p.name)+'</b><br><small>'+esc(p.sku)+'</small></span></button></td><td>'+esc(p.location||"—")+'</td><td>'+Number(p.quantity||0)+'</td><td>'+esc(p.condition||"—")+'</td><td>'+statusBadge(state(p))+(p.maintenance_note&&p.maintenance_status==="Under Technical Repair"?'<br><small>'+esc(p.maintenance_note)+'</small>':'')+'</td></tr>').join("")+'</tbody></table></div></details>';
        }).join("");
        return '<section class="panel" style="margin:14px 0"><div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><h2 style="margin:0">'+esc(dept)+'</h2><span class="muted">'+deptProducts.length+' total item records</span></div>'+categorySections+'</section>';
      }).join("")||'<p class="muted">No departments or inventory items have been added yet.</p>';
    }
    document.querySelectorAll("[data-qr]").forEach(b=>b.onclick=()=>showQr(b.dataset.qr));
    document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>openItemProfile(b.dataset.view));
    const printAllButton=$("printAllQr");if(printAllButton)printAllButton.onclick=printAllQrs;
    const printListButton=$("printProductList");if(printListButton)printListButton.onclick=printProductList;
    const downloadButton=$("downloadProducts");if(downloadButton)downloadButton.onclick=downloadProductsCsv;
    const addButton=$("add");if(addButton)addButton.style.display=canManage?"":"none";
    ["addcat","addloc","directCheckoutOpen"].forEach(id=>{const el=$(id);if(el)el.style.display=canManage?"":"none";});
    document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>edit(b.dataset.edit));
    document.querySelectorAll("[data-delete]").forEach(b=>b.onclick=()=>deleteProduct(b.dataset.delete));
    $("activity").innerHTML="<p>"+esc(departmentRecords.find(d=>d.id===profile.department_id)?.name||"All departments")+" inventory workspace connected.</p>";
    $("cats").innerHTML=categories.map(c=>{const count=products.filter(p=>p.category===c).length;return '<button type="button" class="stock-category-button '+(count?'':'zero')+'" data-category-filter="'+esc(c)+'"><span>'+esc(c)+'</span><b>'+count+' assets</b></button>';}).join("");
    $("categoryOptions").innerHTML=categories.map(x=>'<option value="'+esc(x)+'">').join("");
    $("departmentOptions").innerHTML=departments.map(x=>'<option value="'+esc(x)+'">').join("");
    $("locationOptions").innerHTML=locations.map(x=>'<option value="'+esc(x)+'">').join("");
    $("catlist").innerHTML=categories.map(x=>'<div class="catline">'+esc(x)+'</div>').join("");
    $("loclist").innerHTML=locationRecords.map(x=>{
      const dept=departmentRecords.find(d=>String(d.id)===String(x.department_id));
      const allowed=canManage&&(profile.role==="system_admin"||String(x.department_id)===String(profile.department_id));
      return `<div class="catline" style="display:flex;justify-content:space-between;align-items:center;gap:12px"><span>${esc(x.name)} <small class="muted">· ${esc(dept?.name||"Department")}</small></span>${allowed?`<span class="actions"><button type="button" class="link" data-edit-location="${esc(x.id)}">Edit</button><button type="button" class="link" style="color:#ef4444" data-delete-location="${esc(x.id)}">Delete</button></span>`:""}</div>`;
    }).join("")||'<p class="muted">No locations have been added yet.</p>';
    document.querySelectorAll("[data-edit-location]").forEach(b=>b.onclick=()=>editLocation(b.dataset.editLocation));
    document.querySelectorAll("[data-delete-location]").forEach(b=>b.onclick=()=>deleteLocation(b.dataset.deleteLocation));
    renderInventoryReport();
    const reqBody=$("reqrows");
    if(reqBody){reqBody.innerHTML=requestLoadError?'<tr><td colspan="7">Could not load requests: '+esc(requestLoadError)+'</td></tr>':requests.map(r=>{
      const status=String(r.status||"Pending");
      const agreementSummary=responsibilityAgreementSummary(r.notes);
      const actions=!canManage?"View only":status==="Pending"
        ? '<button class="link" data-approve-request="'+esc(r.id)+'">Approve</button> <button class="link" data-decline-request="'+esc(r.id)+'">Decline</button>'
        : status==="Approved" ? '<button class="link" data-checkout-request="'+esc(r.id)+'">Record Checkout</button>' : "—";
      const item=products.find(p=>String(p.id)===String(r.product_id));
      return '<tr><td><b>'+esc(r.item_name||"")+'</b><br><small>'+esc(r.sku||"")+'</small><br><small style="color:#647994;white-space:normal">'+esc(item?.description||"No description provided.")+'</small></td><td>'+esc(r.requester_name||"")+'<br><small>ID: '+esc(r.requester_id||"")+" · "+esc(r.department||"")+'</small></td><td>'+esc(r.contact||"")+'</td><td><b>Quantity: '+esc(r.quantity||1)+'</b><br>'+esc(r.purpose||"")+(agreementSummary?'<br><small style="color:#16845c">✓ '+esc(agreementSummary)+'</small>'+responsibilitySignatureImage(r.notes):"")+'<br><small>Requested checkout: '+esc(r.checkout_date||"—")+" · Due: "+esc(r.return_date||"—")+'</small></td><td>'+esc(r.submitted_at?new Date(r.submitted_at).toLocaleString():"—")+'</td><td><b>'+esc(status)+'</b><br><small>'+esc(r.reference||"")+'</small></td><td>'+actions+'</td></tr>';
    }).join("")||'<tr><td colspan="7">No requests have been submitted yet.</td></tr>';}
    const damageBody=$("damageReportRows");
    if(damageBody){
      damageBody.innerHTML=damageLoadError?'<tr><td colspan="8">Could not load damage reports: '+esc(damageLoadError)+'</td></tr>':damageReports.map(r=>{
        const status=String(r.status||"Pending");
        const actions=profile.role==="staff"?"View only":(status==="Pending"
          ? '<button class="link" data-damage-status="Under Review" data-report-id="'+esc(r.id)+'">Start Review</button> <button class="link" data-damage-status="Resolved" data-report-id="'+esc(r.id)+'">Resolve</button> <button class="link" data-damage-status="Item Unusable" data-report-id="'+esc(r.id)+'">Mark Unusable</button>'
          : status==="Under Review" ? '<button class="link" data-damage-status="Resolved" data-report-id="'+esc(r.id)+'">Resolve</button> <button class="link" data-damage-status="Item Unusable" data-report-id="'+esc(r.id)+'">Mark Unusable</button>' : status==="Item Unusable" ? '<button class="link" data-damage-status="Resolved" data-report-id="'+esc(r.id)+'">Mark Repaired</button>' : esc(actorDisplayName(r.reviewed_by)))+' <button class="link" style="color:#ef4444" data-delete-damage="'+esc(r.id)+'">Delete</button>';
        const evidenceUrl=r.photo_path?sb.storage.from("damage-evidence").getPublicUrl(r.photo_path).data.publicUrl:"";
        return '<tr><td><b>'+esc(r.reference)+'</b><br><small>'+esc(r.submitted_at?new Date(r.submitted_at).toLocaleString():"—")+'</small></td><td><b>'+esc(r.item_name)+'</b><br><small>'+esc(r.sku)+'</small></td><td>'+esc(r.department)+'<br><small>'+esc(r.location)+'</small></td><td>'+esc(r.issue_type)+'<br><small>'+esc(r.severity)+'</small></td><td>'+esc(r.reporter_name)+'<br><small>'+esc(r.reporter_id||"—")+" · "+esc(r.contact)+'<br>'+esc(r.reporter_email||"")+'</small></td><td>'+esc(r.description)+(evidenceUrl?'<br><a href="'+esc(evidenceUrl)+'" target="_blank" rel="noopener">View damage photo</a>':"")+'</td><td><b>'+esc(status)+'</b>'+(r.resolution_notes?'<br><small>'+esc(r.resolution_notes)+'</small>':"")+'</td><td>'+actions+'</td></tr>';
      }).join("")||'<tr><td colspan="8">No damage reports have been submitted.</td></tr>';
    }
    const checkoutBody=$("checkoutRows");
    if(checkoutBody){
      const records=requests.filter(r=>["Checked Out","Returned"].includes(String(r.status)));
      checkoutBody.innerHTML=records.map(r=>{
        const overdue=r.status==="Checked Out"&&r.return_date&&r.return_date<new Date().toISOString().slice(0,10);
        const status=overdue?"Overdue":r.status;
        const agreementSummary=responsibilityAgreementSummary(r.notes);
        const deleteButton=!canManage?"":r.status==="Returned"
          ? ' <button class="link" data-delete-checkout="'+esc(r.id)+'" style="color:#ef4444">Delete</button>'
          : ' <button class="link" disabled title="Record the item return before deleting this log." style="opacity:.45;cursor:not-allowed">Delete</button>';
        const action=!canManage?"View only":r.status==="Checked Out"
          ? '<button class="link" data-return-request="'+esc(r.id)+'">Mark Returned</button>'+deleteButton
          : '<small>Condition: '+esc(r.return_condition||"Not recorded")+'</small>'+(r.return_notes?'<small style="display:block">Notes: '+esc(r.return_notes)+'</small>':"")+deleteButton;
        return '<tr><td>'+esc(r.reference||"—")+'<br><small>'+esc(r.sku||"")+'</small></td><td>'+esc(r.item_name||"")+'<br><small>Quantity: '+esc(r.quantity||1)+'</small></td><td>'+esc(r.requester_name||"")+'<br><small>ID: '+esc(r.requester_id||"—")+' · '+esc(r.department||"—")+'</small>'+(agreementSummary?'<br><small style="color:#16845c">✓ '+esc(agreementSummary)+'</small>'+responsibilitySignatureImage(r.notes):"")+'</td><td>'+esc(r.checked_out_at?new Date(r.checked_out_at).toLocaleString():"—")+'<br><small>By: '+esc(r.checked_out_by||"—")+'</small></td><td>'+esc(r.return_date||"—")+'</td><td>'+esc(r.returned_at?new Date(r.returned_at).toLocaleString():"—")+'<br><small>Received: '+esc(r.received_by||"—")+'</small></td><td><b>'+esc(status)+'</b></td><td>'+action+'</td></tr>';
      }).join("")||'<tr><td colspan="8">No checkout records yet. Use Direct Checkout or record checkout after approving a request.</td></tr>';
    }
    const ownDepartment=departmentRecords.find(d=>d.id===profile.department_id);    for(const [selectId,quantityLabel] of [["inProduct","available"],["outProduct","available"]]){
      const select=$(selectId);
      if(select){
        const eligible=products.filter(p=>profile.role==="system_admin"||p.department_id===profile.department_id);
        select.innerHTML='<option value="">Select an inventory item</option>'+eligible.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+' · '+esc(p.sku)+' · '+Number(p.quantity)+' in stock</option>').join("");
      }
    }
    const updateMovementDepartment=(selectId,departmentInputId)=>{
      const selected=products.find(p=>String(p.id)===String($(selectId)?.value||""));
      const field=$(departmentInputId);
      if(field)field.value=selected?.department||ownDepartment?.name||"Select an inventory item";
    };
    updateMovementDepartment("inProduct","inDepartment");
    updateMovementDepartment("outProduct","outDepartment");
    ["inProduct","outProduct"].forEach((selectId)=>{
      const select=$(selectId);
      if(select)select.onchange=()=>updateMovementDepartment(selectId,selectId==="inProduct"?"inDepartment":"outDepartment");
    });
    const movementRows=$("stockMovementRows");
    if(movementRows){
      movementRows.innerHTML=stockMovements.map(t=>{
        const product=Array.isArray(t.inventory_products)?t.inventory_products[0]:t.inventory_products;
        const dept=Array.isArray(t.inventory_departments)?t.inventory_departments[0]:t.inventory_departments;
        const actor=actorDisplayName(t.performed_by_email);
        const canDelete=profile.role==="system_admin"||(profile.role==="department_admin"&&String(t.department_id||"")===String(profile.department_id||""));
        return '<tr><td>'+esc(new Date(t.created_at).toLocaleString())+'</td><td><b style="color:'+(t.movement_type==="stock_in"?"#4bd49a":"#ffb45d")+'">'+(t.movement_type==="stock_in"?"＋ Stock In":"− Stock Out")+'</b></td><td>'+esc(product?.name||"Deleted item")+'<br><small>'+esc(product?.sku||"")+'</small></td><td>'+esc(t.quantity)+'</td><td>'+esc(dept?.name||"")+'</td><td>'+esc(actor||"")+'</td><td>'+esc(t.reference_note||"—")+'</td><td>'+(canDelete?'<button type="button" class="link" data-delete-movement="'+esc(t.id)+'" style="color:#ff7777">Delete</button>':'—')+'</td></tr>';
      }).join("")||'<tr><td colspan="8">No stock movements recorded yet.</td></tr>';
    }
    const directProduct=$("directProduct");
    if(directProduct)directProduct.innerHTML=products.filter(p=>Number(p.quantity)>0&&p.borrowable).map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+' · '+esc(p.sku)+' ('+Number(p.quantity)+' available)</option>').join("")||'<option value="">No borrowable items available</option>';
  }
  async function deleteStockMovement(id){
    const movement=stockMovements.find(t=>String(t.id)===String(id));if(!movement)return;
    const product=Array.isArray(movement.inventory_products)?movement.inventory_products[0]:movement.inventory_products;
    const label=movement.movement_type==="stock_in"?"Stock In":"Stock Out";
    if(!confirm("Permanently delete this "+label+" log entry for "+(product?.name||"this item")+"? This removes the history record only; it will NOT change the current inventory quantity."))return;
    const {data,error}=await sb.from("inventory_stock_movements").delete().eq("id",id).select("id").maybeSingle();
    if(error)throw new Error("Could not delete stock movement: "+error.message);
    if(!data)throw new Error("The log entry was not deleted. Check department permissions and refresh.");
    await loadData();render();msg(label+" log entry deleted. Inventory quantity was not changed.");
  }
  async function submitStockMovement(formId,type){
    const form=$(formId);if(!form)return;
    form.onsubmit=async e=>{
      e.preventDefault();
      const productId=$(type==="stock_in"?"inProduct":"outProduct").value;
      const quantity=Number($(type==="stock_in"?"inQuantity":"outQuantity").value);
      const note=$(type==="stock_in"?"inNote":"outNote").value.trim();
      if(!productId)return alert("Please select an inventory item.");
      if(!Number.isSafeInteger(quantity)||quantity<1)return alert("Enter a whole-number quantity greater than zero.");
      const button=form.querySelector('button[type="submit"]');button.disabled=true;
      try{
        const {error}=await sb.rpc("record_inventory_stock_movement",{
          p_product_id:productId,p_movement_type:type,p_quantity:quantity,p_reference_note:note
        });
        if(error)throw new Error(error.message);
        form.reset();
        await loadData();render();
        msg(type==="stock_in"?"Stock In saved. Inventory quantity increased.":"Stock Out saved. Inventory quantity decreased.");
      }catch(err){alert("Could not record "+(type==="stock_in"?"Stock In":"Stock Out")+": "+err.message);}
      finally{button.disabled=false;}
    };
  }
  submitStockMovement("inForm","stock_in");
  submitStockMovement("outForm","stock_out");
  function stockLogCsv(){
    const headers=["Date","Movement Type","Item","SKU","Quantity","Department","Recorded By","Reference / Note"];
    const rows=stockMovements.map(t=>{
      const p=Array.isArray(t.inventory_products)?t.inventory_products[0]:t.inventory_products;
      const d=Array.isArray(t.inventory_departments)?t.inventory_departments[0]:t.inventory_departments;
      const a=actorDisplayName(t.performed_by_email);
      return [t.created_at,t.movement_type==="stock_in"?"Stock In":"Stock Out",p?.name,p?.sku,t.quantity,d?.name,a,t.reference_note];
    });
    const csv=[headers,...rows].map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
    const blob=new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="YOURSTOCKS-Stock-Movement-Log-"+new Date().toISOString().slice(0,10)+".csv";a.click();URL.revokeObjectURL(url);
  }
  function printStockLog(){
    const rows=$("stockMovementRows")?.innerHTML||"";
    const w=window.open("","_blank");if(!w)return alert("Please allow pop-ups to print the Stock Movement Log.");
    w.document.write('<!doctype html><html><head><title>YOURSTOCKS Stock Movement Log</title><style>body{font:12px Arial;margin:24px}h1{font-size:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:7px;text-align:left}th{background:#eee}@media print{body{margin:12mm}}</style></head><body><h1>YOURSTOCKS · Stock Movement Log</h1><p>Generated: '+new Date().toLocaleString()+'</p><table><thead><tr><th>Date & Time</th><th>Type</th><th>Item / SKU</th><th>Quantity</th><th>Department</th><th>Recorded By</th><th>Reference / Note</th><th>Action</th></tr></thead><tbody>'+rows+'</tbody></table><script>window.onload=()=>window.print();<\\/script></body></html>');w.document.close();
  }
  $("downloadStockLog").onclick=stockLogCsv;
  $("printStockLog").onclick=printStockLog;

  function categoryCode(category){
    // Compare category names without spaces, punctuation, or case differences.
    const key=String(category??"").trim().toLowerCase().replace(/[^a-z0-9]/g,"");
    const codes={
      electronics:"EL",electronic:"EL",computer:"EL",computers:"EL",
      equipment:"EQ",
      asset:"AST",assets:"AST",
      furniture:"FUR",
      supply:"SUP",supplies:"SUP",
      vehicle:"VEH",vehicles:"VEH",
      tool:"TLS",tools:"TLS",
      officesupply:"OS",officesupplies:"OS",
      appliance:"APP",appliances:"APP"
    };
    const code=codes[key];
    if(code)return code;
    throw new Error("Unsupported category: "+String(category||"(blank)")+". Choose Electronics, Equipment, Assets, Furniture, Supplies, Vehicles, Tools, Office Supplies, or Appliances.");
  }
  async function nextSkus(category,count){
    const code=categoryCode(category),prefix="SL-"+code+"-";
    const {data,error}=await sb.from("inventory_products").select("sku").eq("category",category).like("sku",prefix+"%");
    if(error)throw error;    const used=new Set((data||[]).map(x=>Number(String(x.sku).slice(prefix.length))).filter(n=>Number.isSafeInteger(n)&&n>0));
    const result=[];let candidate=1;
    while(result.length<count){if(!used.has(candidate)){result.push(prefix+String(candidate).padStart(3,"0"));used.add(candidate);}candidate++;}
    return result;
  }
  async function approveRequest(id){
    const request=requests.find(r=>String(r.id)===String(id));if(!request)return;
    if(String(request.status||"Pending")!=="Pending")throw new Error("This request is no longer pending.");
    if(!confirm("Approve request "+(request.reference||"")+" for "+(request.item_name||"this item")+"?"))return;
    const {data,error}=await sb.from("inventory_requests").update({status:"Approved",approved_at:new Date().toISOString()}).eq("id",id).eq("status","Pending").select("id,status").maybeSingle();
    if(error)throw new Error("Could not approve request: "+error.message);
    if(!data)throw new Error("The request was not updated. Refresh and check its current status.");
    await notifyRequestEmail("status_changed",id);
    await loadData();render();msg("Request approved. Record checkout when the item is handed over.");
  }
  async function declineRequest(id){
    const request=requests.find(r=>String(r.id)===String(id));if(!request)return;
    if(!confirm("Decline request "+(request.reference||"")+" from "+(request.requester_name||"this borrower")+"?"))return;
    const {data,error}=await sb.from("inventory_requests").update({status:"Declined"}).eq("id",id).eq("status","Pending").select("id").maybeSingle();
    if(error)throw new Error("Could not decline request: "+error.message);
    if(!data)throw new Error("This request is no longer pending.");
    await notifyRequestEmail("status_changed",id);
    await loadData();render();msg("Request declined.");
  }
  async function checkoutApprovedRequest(id){
    const {data,error}=await sb.rpc("record_inventory_checkout",{p_request_id:id});
    if(error)throw new Error("Checkout could not be recorded: "+error.message);
    await notifyRequestEmail("status_changed",id);
    await loadData();render();msg("Approved request checked out. Available quantity updated.");
  }
  async function deleteDamageReport(id){
    const report=damageReports.find(r=>String(r.id)===String(id));if(!report)return;
    const ok=confirm("Permanently delete damage report "+report.reference+" for "+report.item_name+"? This cannot be undone. Download or print the log first if you need to keep a record.");
    if(!ok)return;
    const {data,error}=await sb.from("inventory_damage_reports").delete().eq("id",id).select("id").maybeSingle();
    if(error)throw new Error("Could not delete damage report: "+error.message);
    if(!data)throw new Error("Report was not deleted. You may not have permission to delete reports for this department.");
    await loadData();render();msg("Damage report "+report.reference+" deleted.");
  }
  async function updateDamageReport(id,nextStatus){
    const report=damageReports.find(r=>String(r.id)===String(id));if(!report)return;
    const isRepairing=nextStatus==="Item Unusable";
    const isMarkingRepaired=nextStatus==="Resolved"&&report.status==="Item Unusable";
    const note=nextStatus==="Under Review"?"":(prompt(isMarkingRepaired?"Add repair details (what was fixed and when):":"Add resolution or follow-up notes (optional):",report.resolution_notes||"")??null);
    if(note===null)return;
    let repairedCondition="";
    if(isMarkingRepaired){
      repairedCondition=(prompt("After inspecting the repaired item, enter its condition (New, Good, or Fair):","Good")||"").trim();
      if(!["New","Good","Fair"].includes(repairedCondition)){alert("Repair cancelled. Enter New, Good, or Fair after inspecting the item.");return;}
    }
    const now=new Date().toISOString();
    const previousProduct=products.find(p=>String(p.id)===String(report.product_id));
    if((isRepairing||isMarkingRepaired)&&report.product_id){
      const productPatch=isRepairing
        ? {maintenance_status:"Under Technical Repair",maintenance_note:note.trim()||("Damage report "+report.reference),maintenance_updated_at:now,condition:"Damaged"}
        : {maintenance_status:"Normal",maintenance_note:note.trim(),maintenance_updated_at:now,condition:repairedCondition};
      const {data:productData,error:productError}=await sb.from("inventory_products").update(productPatch).eq("id",report.product_id).select("id").maybeSingle();
      if(productError)throw new Error("Could not update the item's maintenance status: "+productError.message);
      if(!productData)throw new Error("The item was not updated. Check department permissions and refresh.");
    }
    const patch={status:nextStatus,reviewed_by:profile.display_name||"Administrator",reviewed_at:now,resolution_notes:note.trim()};
    const {data,error}=await sb.from("inventory_damage_reports").update(patch).eq("id",id).select("id,status").maybeSingle();
    if(error||!data){
      if((isRepairing||isMarkingRepaired)&&previousProduct){
        const rollback={maintenance_status:previousProduct.maintenance_status||"Normal",maintenance_note:previousProduct.maintenance_note||"",maintenance_updated_at:previousProduct.maintenance_updated_at||null,condition:previousProduct.condition};
        await sb.from("inventory_products").update(rollback).eq("id",report.product_id);
      }
      if(error)throw new Error("Could not update damage report: "+error.message);
      throw new Error("The report was not updated. Check department permissions and refresh.");
    }
    await notifyDamageEmail("damage_status_changed",id);
    await loadData();render();
    msg(isRepairing?"Item marked Under Technical Repair and hidden from public requests.":isMarkingRepaired?"Repair recorded. Item maintenance hold removed; availability still depends on its recorded quantity.":"Damage report "+report.reference+" updated to "+nextStatus+".");
  }
  async function returnCheckedOutItem(id){
    const condition=prompt("Condition on return (New, Good, Fair, Damaged, or Missing parts):","Good");
    if(condition===null)return;
    const notes=prompt("Return notes (damage, missing accessories, or other details):","")??"";
    const {error}=await sb.rpc("record_inventory_return",{p_request_id:id,p_return_condition:condition.trim(),p_return_notes:notes.trim()});
    if(error)throw new Error("Return could not be recorded: "+error.message);
    await notifyRequestEmail("status_changed",id);
    await loadData();render();msg("Return recorded. Item quantity and condition history updated.");
  }
  async function deleteCheckoutLogEntry(id){
    if(profile.role==="staff")throw new Error("Only inventory administrators can delete checkout log entries.");
    const record=requests.find(r=>String(r.id)===String(id));
    if(!record)throw new Error("Checkout record not found. Refresh the page and try again.");
    if(record.status!=="Returned")throw new Error("This item is still checked out. Record its return before deleting the log.");
    const ok=confirm("Permanently delete checkout log "+(record.reference||"") +" for "+(record.item_name||"this item")+"? This removes the request and its checkout/return history. It cannot be undone. Print or download the log first if you need to keep a copy.");
    if(!ok)return;
    let query=sb.from("inventory_requests").delete().eq("id",id).eq("status","Returned");
    if(profile.role==="department_admin")query=query.eq("department_id",profile.department_id);
    const {data,error}=await query.select("id").maybeSingle();
    if(error)throw new Error("Could not delete checkout log: "+error.message);
    if(!data)throw new Error("The log was not deleted. It may already be removed or you may not have permission.");
    await loadData();render();msg("Checkout & Return Log entry deleted.");
  }

  function openDirectCheckout(){
    const form=$("directCheckoutForm");if(!form)return;
    form.reset();const today=new Date().toISOString().slice(0,10);
    $("directCheckoutDate").value=today;$("directDueDate").min=today;
    $("directCheckoutModal").classList.add("open");
  }
  $("directCheckoutOpen").onclick=openDirectCheckout;
  $("directCheckoutCancel").onclick=()=>$("directCheckoutModal").classList.remove("open");
  $("directCheckoutForm").onsubmit=async e=>{
    e.preventDefault();
    const dueDate=$("directDueDate").value;
    if(!dueDate||dueDate<$("directCheckoutDate").value)return msg("Due date must be on or after the checkout date.",true);
    const {data,error}=await sb.rpc("record_inventory_checkout",{
      p_product_id:$("directProduct").value,
      p_borrower_name:$("directBorrower").value.trim(),
      p_borrower_id:$("directBorrowerId").value.trim(),
      p_department:$("directDepartment").value.trim(),
      p_contact:$("directContact").value.trim(),
      p_purpose:$("directPurpose").value.trim(),
      p_due_date:dueDate,
      p_notes:$("directNotes").value.trim()
    });
    if(error)return msg("Direct checkout failed: "+error.message,true);
    $("directCheckoutModal").classList.remove("open");await loadData();render();
    const record=Array.isArray(data)?data[0]:data;
    msg("Checkout recorded. Reference: "+(record?.reference||"created")+".");
  };

  function damageLogRows(){ return damageReports.slice(); }
  function printDamageLog(){
    const rows=damageLogRows();
    const cell=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    const body=rows.map(r=>'<tr>'+
      '<td>'+cell(r.reference)+'<br>'+cell(r.submitted_at?new Date(r.submitted_at).toLocaleString():"")+'</td>'+
      '<td>'+cell(r.item_name)+'<br>'+cell(r.sku)+'</td>'+
      '<td>'+cell(r.department)+'<br>'+cell(r.location)+'</td>'+
      '<td>'+cell(r.issue_type)+'<br>'+cell(r.severity)+'</td>'+
      '<td>'+cell(r.reporter_name)+'<br>'+cell(r.reporter_id)+'<br>'+cell(r.contact)+'</td>'+
      '<td>'+cell(r.description)+'</td>'+
      '<td>'+cell(r.status)+'<br>'+cell(r.resolution_notes)+'</td></tr>').join("");
    const w=window.open("","_blank");
    if(!w)return msg("Allow pop-ups to print the Damage Reports Log.",true);
    w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>YOURSTOCKS - Damage Reports Log</title><style>body{font:11px Arial,sans-serif;color:#111;margin:24px}h1{font-size:20px;margin:0 0 4px}p{margin:4px 0 18px;color:#444}table{width:100%;border-collapse:collapse}th,td{border:1px solid #777;padding:7px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#eee}.sign{margin-top:38px;display:flex;gap:50px}.sign div{width:45%;border-top:1px solid #333;padding-top:6px}@page{size:landscape;margin:10mm}@media print{body{margin:0}thead{display:table-header-group}tr{break-inside:avoid}}</style></head><body><h1>YOURSTOCKS · Office Item & Equipment Tracking</h1><h2>Damage Reports Log</h2><p>Generated: '+cell(new Date().toLocaleString())+' · Total records: '+rows.length+'</p><table><thead><tr><th>Reference / Date</th><th>Item / SKU</th><th>Department / Location</th><th>Issue / Severity</th><th>Reported By / Contact</th><th>Description</th><th>Status / Resolution</th></tr></thead><tbody>'+(body||'<tr><td colspan="7">No damage reports recorded.</td></tr>')+'</tbody></table><div class="sign"><div>Prepared by / Signature</div><div>Reviewed by / Signature</div></div><script>window.onload=()=>window.print();<\\/script></body></html>');
    w.document.close();
  }
  function downloadDamageLogCsv(){
    const rows=damageLogRows();
    const headers=["Reference","Submitted Date","Item Name","SKU","Department","Location","Reporter Name","Reporter ID","Contact","Issue Type","Severity","Description","Status","Reviewed By","Reviewed Date","Resolution Notes"];
    const values=rows.map(r=>[r.reference,r.submitted_at?new Date(r.submitted_at).toLocaleString():"",r.item_name,r.sku,r.department,r.location,r.reporter_name,r.reporter_id,r.contact,r.issue_type,r.severity,r.description,r.status,actorDisplayName(r.reviewed_by),r.reviewed_at?new Date(r.reviewed_at).toLocaleString():"",r.resolution_notes]);
    const csv=[headers,...values].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\\r\\n");
    const blob=new Blob(["\\uFEFF",csv],{type:"text/csv;charset=utf-8;"});
    const url=URL.createObjectURL(blob);const a=document.createElement("a");
    a.href=url;a.download="YOURSTOCKS-Damage-Reports-Log-"+new Date().toISOString().slice(0,10)+".csv";
    document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
    msg("Damage Reports Log downloaded. Open the CSV file in Excel.");
  }
  $("printDamageLog").onclick=printDamageLog;
  $("downloadDamageCsv").onclick=downloadDamageLogCsv;

  function checkoutLogRows(){
    return requests.filter(r=>["Checked Out","Returned"].includes(String(r.status)));
  }
  function exportCheckoutLogPrint(){
    const rows=checkoutLogRows();
    const escCell=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
    const body=rows.map(r=>'<tr>'+
      '<td>'+escCell(r.reference)+'</td><td>'+escCell(r.sku)+'<br>'+escCell(r.item_name)+'<br><small>'+escCell(products.find(p=>String(p.id)===String(r.product_id))?.description||"No description provided.")+'</small></td>'+
      '<td>'+escCell(r.requester_name)+'<br>ID: '+escCell(r.requester_id)+'<br>'+escCell(r.department)+'</td>'+
      '<td>'+escCell(r.checked_out_at?new Date(r.checked_out_at).toLocaleDateString():"")+'<br>By: '+escCell(actorDisplayName(r.checked_out_by))+'</td>'+
      '<td>'+escCell(r.return_date)+'</td>'+
      '<td>'+escCell(r.returned_at?new Date(r.returned_at).toLocaleDateString():"")+'<br>By: '+escCell(actorDisplayName(r.received_by))+'</td>'+
      '<td>'+escCell(r.status)+'</td><td>'+escCell(r.return_condition||"Pending")+'<br>'+escCell(r.return_notes||"")+'</td></tr>').join("");
    const w=window.open("","_blank");
    if(!w)return msg("Allow pop-ups to print the Checkout & Return Log.",true);
    w.document.write('<!doctype html><html><head><title>COM-FSM Student Life - Checkout & Return Log</title><style>'+
      'body{font:12px Arial,sans-serif;color:#111;margin:24px}h1{font-size:20px;margin:0 0 4px}p{margin:4px 0 18px;color:#444}table{width:100%;border-collapse:collapse}th,td{border:1px solid #777;padding:7px;text-align:left;vertical-align:top}th{background:#eee} .sign{margin-top:38px;display:flex;gap:50px}.sign div{width:45%;border-top:1px solid #333;padding-top:6px}@media print{body{margin:12mm}thead{display:table-header-group}tr{break-inside:avoid}}'+
      '</style></head><body><h1>COM-FSM · Student Life</h1><h2>Checkout & Return Log</h2><p>Generated: '+escCell(new Date().toLocaleString())+' · Total records: '+rows.length+'</p>'+
      '<table><thead><tr><th>Reference</th><th>Item / SKU</th><th>Borrower / ID / Department</th><th>Checkout / Issued by</th><th>Due date</th><th>Return / Received by</th><th>Status</th><th>Condition / Notes</th></tr></thead><tbody>'+
      (body||'<tr><td colspan="8">No checkout records available.</td></tr>')+'</tbody></table>'+
      '<div class="sign"><div>Prepared by / Signature</div><div>Reviewed by / Signature</div></div><script>window.onload=()=>window.print();<\/script></body></html>');
    w.document.close();
  }
  function downloadCheckoutLogCsv(){
    const rows=checkoutLogRows();
    const headers=["Reference","SKU","Item","Borrower","Borrower ID","Department","Contact","Purpose","Checkout Date","Checked Out By","Due Date","Return Date","Received By","Status","Return Condition","Return Notes"];
    const values=rows.map(r=>[r.reference,r.sku,r.item_name,r.requester_name,r.requester_id,r.department,r.contact,r.purpose,r.checked_out_at?new Date(r.checked_out_at).toLocaleString():"",actorDisplayName(r.checked_out_by),r.return_date,r.returned_at?new Date(r.returned_at).toLocaleString():"",actorDisplayName(r.received_by),r.status,r.return_condition,r.return_notes]);
    const csv=[headers,...values].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
    const blob=new Blob(["\\uFEFF",csv],{type:"text/csv;charset=utf-8;"});
    const url=URL.createObjectURL(blob);const a=document.createElement("a");
    a.href=url;a.download="YOURSTOCKS-Checkout-Return-Log-"+new Date().toISOString().slice(0,10)+".csv";
    document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
    msg("Checkout & Return Log CSV downloaded.");
  }
  $("printCheckoutLog").onclick=exportCheckoutLogPrint;
  $("downloadCheckoutCsv").onclick=downloadCheckoutLogCsv;
  async function deleteProduct(id){
    const p=products.find(x=>x.id===id);if(!p)return;
    if(!confirm("Permanently delete "+p.name+" ("+p.sku+") from inventory? This cannot be undone. Historical request and transaction records are not deleted."))return;
    try{if(p.image_path)await removeItemPhoto(p.image_path);const {error}=await sb.from("inventory_products").delete().eq("id",id);if(error)throw error;await loadData();render();alert("Item deleted from inventory.");}
    catch(err){alert("Could not delete item: "+err.message);}
  }
  function printAllQrs(){
    if(!products.length)return msg("There are no inventory items to print.",true);
    const printWindow=window.open("","_blank","width=900,height=700");
    if(!printWindow)return msg("Please allow pop-ups to print QR labels.",true);
    const temp=document.createElement("div");
    temp.style.cssText="position:fixed;left:-10000px;top:0";
    document.body.appendChild(temp);
    const labels=products.map((p,index)=>{
      const holder=document.createElement("div");temp.appendChild(holder);
      const url=location.origin+location.pathname+"?item="+encodeURIComponent(p.sku);
      new QRCode(holder,{text:url,width:220,height:220,correctLevel:QRCode.CorrectLevel.M});
      const canvas=holder.querySelector("canvas");
      const image=holder.querySelector("img");
      const src=canvas?canvas.toDataURL("image/png"):(image?image.src:"");
      return '<article class="label"><img class="qr" src="'+src+'" alt="QR code for '+esc(p.sku)+'"><div class="name">'+esc(p.name)+'</div><div class="sku">'+esc(p.sku)+'</div><div class="owner">'+esc(/^COM-FSM\b/i.test(String(p.department||""))?p.department:(p.department?"COM-FSM "+p.department:"Department not specified"))+'</div><div class="category">'+esc(p.category||"")+'</div></article>';
    }).join("");
    temp.remove();
    printWindow.document.open();
    printWindow.document.write('<!doctype html><html><head><meta charset="utf-8"><title>YOURSTOCKS - All QR Labels</title><style>@page{size:letter portrait;margin:0.35in}*{box-sizing:border-box}body{font-family:Arial,sans-serif;margin:0;color:#111}.sheet{display:grid;grid-template-columns:repeat(3,1fr);gap:0.08in}.label{height:2.35in;border:1px dashed #999;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0.08in;overflow:hidden;break-inside:avoid;page-break-inside:avoid}.qr{width:1.35in;height:1.35in;object-fit:contain}.name{font-size:10pt;font-weight:700;line-height:1.15;margin-top:0.04in;max-width:100%;overflow-wrap:anywhere}.sku{font-size:9pt;font-weight:700;margin-top:0.025in}.category{font-size:7pt;color:#555;margin-top:0.02in}.owner{font-size:8pt;font-weight:700;color:#17365d;margin-top:0.035in;overflow-wrap:anywhere}.qr-owner{font-weight:700;color:#17365d;margin:8px 0 2px!important}.qr-location{font-size:11px;color:#555;margin:0 0 12px!important}@media screen{body{padding:20px}.sheet{max-width:8in;margin:auto}}@media print{body{padding:0}}</style></head><body><main class="sheet">'+labels+'</main><script>window.onload=function(){setTimeout(function(){window.print()},350)};<\/script></body></html>');
    printWindow.document.close();
  }
  function showQr(id){
    const p=products.find(x=>String(x.id)===String(id));
    if(!p)return;
    const modal=$("qrmodal"), qr=$("qrcode");
    $("qrname").textContent=p.name||"";
    $("qrsku").textContent=p.sku||"";
    $("qrowner").textContent=/^COM-FSM\\b/i.test(String(p.department||""))?p.department:(p.department?"COM-FSM "+p.department:"Department not specified");
    qr.innerHTML="";
    modal.classList.add("open");
    const url=location.origin+location.pathname+"?item="+encodeURIComponent(p.sku);
    if(typeof window.QRCode==="undefined"){
      qr.textContent="QR generator is still loading. Please close this window and try again.";
      return;
    }
    try{
      new window.QRCode(qr,{text:url,width:190,height:190,correctLevel:window.QRCode.CorrectLevel?window.QRCode.CorrectLevel.M:undefined});
    }catch(err){
      qr.textContent="Could not create this QR code. Please refresh the page and try again.";
      console.error("QR generation failed:",err);
    }
  }
  function edit(id){const p=products.find(x=>x.id===id);if(!p)return;$("productForm").reset();$("pid").value=p.id;$("currentImagePath").value=p.image_path||"";$("removePhoto").checked=false;showPhotoPreview(p.image_path);$("formtitle").textContent="Edit Asset";$("name").value=p.name;$("sku").value=p.sku;$("category").value=p.category;$("department").value=p.department||"";if(profile.role==="department_admin")$("department").readOnly=true;$("location").value=p.location;$("qty").value=p.quantity;$("reorder").value=p.reorder_level;$("cost").value=p.unit_cost;$("condition").value=p.condition;$("description").value=p.description||"";$("borrowable").checked=p.borrowable;$("serialNumber").value=p.serial_number||"";$("bulkCount").value=1;$("bulkCount").disabled=true;$("modal").classList.add("open");}
  function openAdd(){ $("productForm").reset();$("pid").value="";$("currentImagePath").value="";$("removePhoto").checked=false;showPhotoPreview("");$("formtitle").textContent="Add Assets";$("sku").value="Auto-generated";$("bulkCount").disabled=false;$("bulkCount").value=1;$("serialNumber").value="";const ownDept=departmentRecords.find(d=>d.id===profile.department_id);$("department").value=ownDept?.name||"";$("department").readOnly=profile.role==="department_admin";$("modal").classList.add("open");}
  function showPhotoPreview(path){const file=$("itemPhoto")?.files?.[0];const url=file?URL.createObjectURL(file):(path?sb.storage.from("item-photos").getPublicUrl(path).data.publicUrl:"");$("photoPreview").innerHTML=url?'<img src="'+esc(url)+'" alt="Item photo preview">':'<span>No item photo selected</span>';}
  $("itemPhoto").onchange=()=>showPhotoPreview($("currentImagePath").value);
  $("removePhoto").onchange=()=>{if($("removePhoto").checked){$("itemPhoto").value="";$("photoPreview").innerHTML="<span>Photo will be removed when saved.</span>";}else showPhotoPreview($("currentImagePath").value);};
  $("add").onclick=openAdd;$("cancel").onclick=()=>$("modal").classList.remove("open");$("closeqr").onclick=()=>$("qrmodal").classList.remove("open");$("closeItemProfile").onclick=()=>$("itemProfileModal").classList.remove("open");
  $("productForm").onsubmit=async e=>{
    e.preventDefault();
    const id=$("pid").value, name=$("name").value.trim(), category=$("category").value.trim(), department=$("department").value.trim(), locationName=$("location").value.trim()||"Main Warehouse", count=Math.max(1,Math.min(100,Number($("bulkCount").value)||1)), enteredQuantity=Math.max(0,Number($("qty").value)||0), savedQuantity=count===1?enteredQuantity:1;
    const selectedDepartment=departmentRecords.find(d=>d.name.toLowerCase()===department.toLowerCase());
    if(profile.role==="department_admin"&&selectedDepartment?.id!==profile.department_id)return alert("You can only add inventory to your own department.");
    if(!selectedDepartment)return alert("Choose a department that exists in YOURSTOCKS.");    const base={name,category,department,department_id:selectedDepartment.id,location:locationName,reorder_level:Number($("reorder").value)||0,unit_cost:Number($("cost").value)||0,condition:$("condition").value,description:$("description").value.trim(),borrowable:$("borrowable").checked,public_visible:true,quantity:savedQuantity};
    try{
      const photoFile=$("itemPhoto").files[0]||null;
      const oldPhotoPath=$("currentImagePath").value||"";
      if(id){
        const {error}=await sb.from("inventory_products").update({...base,serial_number:$("serialNumber").value.trim(),sku:$("sku").value.trim()}).eq("id",id);if(error)throw error;
        if($("removePhoto").checked){await removeItemPhoto(oldPhotoPath);const {error:imageError}=await sb.from("inventory_products").update({image_path:null}).eq("id",id);if(imageError)throw imageError;}
        else if(photoFile){const newPath=await uploadItemPhoto(photoFile,selectedDepartment.id,id);const {error:imageError}=await sb.from("inventory_products").update({image_path:newPath}).eq("id",id);if(imageError){await removeItemPhoto(newPath);throw imageError;}if(oldPhotoPath)await removeItemPhoto(oldPhotoPath);}      }else{
        const skus=await nextSkus(category,count);const rows=Array.from({length:count},(_,i)=>({...base,sku:skus[i],serial_number:count===1?$("serialNumber").value.trim():"",quantity:savedQuantity,name:count===1?name:name+" #"+String(i+1).padStart(2,"0")}));
        const {data:created,error}=await sb.from("inventory_products").insert(rows).select("id");if(error)throw error;
        if(photoFile&&created?.length){for(const asset of created){const newPath=await uploadItemPhoto(photoFile,selectedDepartment.id,asset.id);const {error:imageError}=await sb.from("inventory_products").update({image_path:newPath}).eq("id",asset.id);if(imageError){await removeItemPhoto(newPath);throw imageError;}}}
      }
      for(const [table,value] of [["inventory_categories",category],["inventory_locations",locationName]])if(value){const {error}=await sb.from(table).upsert({name:value,department_id:selectedDepartment.id},{onConflict:"department_id,name"});if(error)console.warn(error.message);}
      $("modal").classList.remove("open");await loadData();render();alert(id?"Asset updated.":"Created "+count+" separate asset record(s), each with its own SKU and QR code.");
    }catch(err){alert("Could not save asset: "+err.message);}
  };
  async function chooseDepartmentForSetup(){
    if(profile.role==="department_admin")return profile.department_id;
    const choices=departmentRecords.map((d,i)=>(i+1)+". "+d.name).join("\n");
    const answer=prompt("Enter the number for the department:\n"+choices,"1");
    if(answer===null)return null;
    const selected=departmentRecords[Number(answer)-1];
    if(!selected){alert("Choose a valid department number.");return null;}
    return selected.id;
  }
  $("toggleCategorySetup").onclick=()=>{const panel=$("categorySetupPanel");const opening=panel.style.display==="none";panel.style.display=opening?"block":"none";$("toggleCategorySetup").textContent=opening?"✕ Close Category Setup":"⚙ Set Up Categories";};
  $("addcat").onclick=async()=>{
    const name=prompt("Enter the new inventory category name:");
    if(!name||!name.trim())return;
    const departmentId=await chooseDepartmentForSetup();if(!departmentId)return;
    const {error}=await sb.from("inventory_categories").insert({name:name.trim(),department_id:departmentId});
    if(error){alert("Could not add category: "+error.message);return;}
    await loadData();render();
  };
  async function editLocation(id){
    const record=locationRecords.find(x=>String(x.id)===String(id));if(!record)return;
    const name=prompt("Edit storage location name:",record.name);if(name===null)return;
    if(!name.trim())return alert("Location name cannot be empty.");
    const {error}=await sb.from("inventory_locations").update({name:name.trim()}).eq("id",id);
    if(error){alert("Could not update location: "+error.message);return;}
    await loadData();render();
  }
  async function deleteLocation(id){
    const record=locationRecords.find(x=>String(x.id)===String(id));if(!record)return;
    if(!confirm("Delete the location "+record.name+"? Existing product records will keep their saved location text."))return;
    const {error}=await sb.from("inventory_locations").delete().eq("id",id);
    if(error){alert("Could not delete location: "+error.message);return;}
    await loadData();render();
  }
  $("addloc").onclick=async()=>{
    const name=prompt("Enter the new storage location:");
    if(!name||!name.trim())return;
    const departmentId=await chooseDepartmentForSetup();if(!departmentId)return;
    const {error}=await sb.from("inventory_locations").insert({name:name.trim(),department_id:departmentId});
    if(error){alert("Could not add location: "+error.message);return;}
    await loadData();render();
  };
  $("logout").onclick=async()=>{await sb.auth.signOut();location.reload();};
  function closeMobileMenu(){$("side").classList.remove("open");document.body.classList.remove("mobile-menu-open");$("menu").setAttribute("aria-expanded","false");}
  document.addEventListener("click",e=>{
    const categoryButton=e.target.closest("[data-category-filter]");
    if(categoryButton){
      window.__yourstocksCategoryFilter=categoryButton.dataset.categoryFilter;
      const productsNav=document.querySelector('[data-page="products"]');
      if(productsNav)productsNav.click();
      render();
      return;
    }
    if(e.target.closest("#clearCategoryFilter")){window.__yourstocksCategoryFilter="";render();}
  });
  document.querySelectorAll("[data-page]").forEach(b=>b.onclick=async()=>{const page=b.dataset.page;document.querySelectorAll(".page").forEach(x=>x.classList.toggle("show",x.id===page));document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x.dataset.page===page));$("crumb").textContent=page==="locations"?"Warehouses":page==="damageReports"?"Damage Reports":page.replace(/([A-Z])/g," $1").replace(/^./,c=>c.toUpperCase());closeMobileMenu();if(["users","departments"].includes(page)&&profile.role!=="staff"){try{await loadAdminManagement();}catch(err){alert(err.message);}}});
  $("menu").setAttribute("aria-label","Open navigation menu");$("menu").setAttribute("aria-expanded","false");
  $("menu").onclick=()=>{const open=!$("side").classList.contains("open");$("side").classList.toggle("open",open);document.body.classList.toggle("mobile-menu-open",open);$("menu").setAttribute("aria-expanded",String(open));};
  document.addEventListener("keydown",e=>{if(e.key==="Escape")closeMobileMenu();});
  document.addEventListener("click",e=>{if(document.body.classList.contains("mobile-menu-open")&&!e.target.closest("#side")&&!e.target.closest("#menu"))closeMobileMenu();});
  function downloadProductsCsv(){
    const head=["Name","SKU","Serial Number","Category","Department","Location","Quantity","Condition","Availability","Description"];
    const rows=products.map(p=>[p.name,p.sku,p.serial_number,p.category,p.department,p.location,p.quantity,p.condition,state(p),p.description]);
    const csv=[head,...rows].map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="YOURSTOCKS-Inventory-Items-"+new Date().toISOString().slice(0,10)+".csv";a.click();URL.revokeObjectURL(url);
  }
  function printProductList(){
    const body=products.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+esc(p.sku)+'</td><td>'+esc(p.category)+'</td><td>'+esc(p.department)+'</td><td>'+esc(p.location)+'</td><td>'+Number(p.quantity||0)+'</td><td>'+esc(p.condition||"")+'</td><td>'+esc(state(p))+'</td></tr>').join("");
    const w=window.open("","_blank");if(!w)return alert("Please allow pop-ups to print the inventory list.");
    w.document.write('<!doctype html><html><head><title>YOURSTOCKS Inventory Items</title><style>body{font:12px Arial;margin:24px;color:#111}h1{font-size:20px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #888;padding:7px;text-align:left}th{background:#eee}@media print{body{margin:12mm}}</style></head><body><h1>YOURSTOCKS · All Inventory Items</h1><p>Generated: '+new Date().toLocaleString()+' · Records: '+products.length+'</p><table><thead><tr><th>Product</th><th>SKU</th><th>Category</th><th>Department</th><th>Location</th><th>Qty</th><th>Condition</th><th>Status</th></tr></thead><tbody>'+(body||'<tr><td colspan="8">No inventory records.</td></tr>')+'</tbody></table><script>window.onload=()=>window.print();<\/script></body></html>');w.document.close();
  }
  async function publicView(skuValue){
    document.body.innerHTML='<main style="max-width:680px;margin:30px auto;padding:20px;color:#edf3ff;font:16px system-ui"><h1>YOURSTOCKS · PUBLIC ITEM LOOKUP</h1><p>Loading item details…</p></main>';
    let {data:p,error}=await sb.from("inventory_products").select("id,name,sku,legacy_sku,serial_number,category,department,department_id,location,quantity,condition,description,borrowable,maintenance_status,maintenance_note,maintenance_updated_at,image_path").eq("sku",skuValue).eq("public_visible",true).maybeSingle();
    if((error||!p)&&/^SL-LECT-\\d+$/i.test(skuValue)){({data:p,error}=await sb.from("inventory_products").select("id,name,sku,legacy_sku,serial_number,category,department,department_id,location,quantity,condition,description,borrowable,maintenance_status,maintenance_note,maintenance_updated_at,image_path").eq("legacy_sku",skuValue).eq("public_visible",true).maybeSingle());}
    const main=document.querySelector("main");if(error||!p){main.innerHTML="<h1>Item not found</h1><p>Check the QR code or contact the inventory administrator.</p>";return;}
    const underRepair=p.maintenance_status==="Under Technical Repair";
    const available=Number(p.quantity)>0&&!underRepair;
    const publicStatus=underRepair?"Under Technical Repair – Unavailable at the Moment":available?"Available":"Currently borrowed or unavailable";
    const publicPhoto=photoUrl(p);
    const ownerName=String(p.department||"").trim();
    const ownerLabel=ownerName ? (/^COM-FSM\\b/i.test(ownerName)?ownerName:"COM-FSM "+ownerName) : String(p.location||"Department not specified").trim();
    const ownerCaption=ownerName ? "OWNED BY" : "LOCATION";
    main.innerHTML='<section style="background:#101b2c;border:1px solid #24344b;border-radius:15px;padding:22px"><div style="display:flex;align-items:center;gap:11px;padding:12px 14px;margin-bottom:16px;background:#172b43;border:1px solid #345475;border-radius:12px"><span style="display:grid;place-items:center;width:38px;height:38px;flex:0 0 38px;border-radius:10px;background:#24476b;color:#bfdbfe;font-size:20px">⌂</span><div style="min-width:0"><small style="display:block;color:#a9c5e5;font-size:10px;font-weight:800;letter-spacing:.12em">' + ownerCaption + '</small><strong style="display:block;color:#fff;font-size:16px;line-height:1.35;overflow-wrap:anywhere">' + esc(ownerLabel) + '</strong></div></div><h1>'+esc(p.name)+'</h1>'+(publicPhoto?'<img src="'+esc(publicPhoto)+'" alt="'+esc(p.name)+'" style="display:block;width:100%;max-height:340px;object-fit:contain;background:#0b1626;border:1px solid #24344b;border-radius:12px;margin:12px 0 18px">':'<div style="display:grid;place-items:center;height:150px;background:#0b1626;border:1px dashed #334155;border-radius:12px;margin:12px 0;color:#91a0b6">No item photo available</div>')+'<p>'+esc(p.description||"No description provided.")+'</p><p><b>SKU:</b> '+esc(p.sku)+'</p><p><b>Serial Number:</b> '+esc(p.serial_number||"Not recorded")+'</p><p><b>Category:</b> '+esc(p.category)+'</p><p><b>Department:</b> '+esc(p.department)+'</p><p><b>Location:</b> '+esc(p.location)+'</p><p><b>Condition:</b> '+esc(p.condition)+'</p><p><b>Status:</b> '+statusBadge(underRepair?"Under Technical Repair":available?"Available":"Unavailable")+'</p>'+(underRepair?'<p style="padding:12px;background:#713f12;color:#fef3c7;border:1px solid #eab308;border-radius:9px"><b>Under Technical Repair – Unavailable at the Moment</b><br>This item is temporarily unavailable while the department checks or repairs it.</p>':!available?'<p style="padding:12px;background:#7f1d1d;color:#fee2e2;border:1px solid #ef4444;border-radius:9px"><b>Unavailable at the Moment</b><br>This item cannot be requested right now.</p>':"")+'<div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:16px">'+(p.borrowable&&available?'<button id="requestButton" style="background:#4f8cff;color:white;border:0;border-radius:9px;padding:13px 20px;font-weight:700;cursor:pointer">Request This Item</button>':"")+'<button id="reportDamageButton" style="background:#b45309;color:white;border:0;border-radius:9px;padding:13px 20px;font-weight:700;cursor:pointer">Report Damage</button></div><div id="requestArea" style="margin-top:18px"></div><div id="damageArea" style="margin-top:18px"></div>'+(!available?'<p>'+(underRepair?'Requests are closed while this item is under technical repair.':'Currently borrowed or unavailable. Requests are closed until this item is available again.')+'</p>':"")+'<p style="margin-top:24px">YOURSTOCKS · Office Item & Equipment Tracking</p></section>';
    $("reportDamageButton").onclick=()=>{
      $("damageArea").innerHTML='<form id="publicDamageForm" style="display:grid;gap:10px;border:1px solid #334155;border-radius:12px;padding:16px"><h2>Report an Item Problem</h2><p style="margin:0;color:#aebbd0">Your report will be sent to the department responsible for this item.</p><label>Your full name<input name="reporter_name" required maxlength="120" style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><label>Student / Staff ID (optional)<input name="reporter_id" maxlength="80" style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><label>Phone or other contact<input name="contact" required maxlength="160" style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><label>Email for report confirmation and updates<input name="reporter_email" type="email" required maxlength="180" autocomplete="email" style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><label>What is the problem?<select name="issue_type" required style="display:block;width:100%;padding:10px;box-sizing:border-box"><option value="">Select a problem</option><option>Physical damage</option><option>Not working</option><option>Missing parts or accessories</option><option>Lost or missing item</option><option>Other</option></select></label><label>Severity<select name="severity" required style="display:block;width:100%;padding:10px;box-sizing:border-box"><option>Low</option><option selected>Moderate</option><option>High</option><option>Critical</option></select></label><label>Describe the problem<textarea name="description" required minlength="8" maxlength="3000" rows="4" style="display:block;width:100%;padding:10px;box-sizing:border-box" placeholder="Explain what happened, what is damaged, and any missing parts."></textarea></label><label>Attach a damage photo (optional, JPG/PNG/WEBP, max 5 MB)<input name="damage_photo" type="file" accept="image/jpeg,image/png,image/webp" style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><button type="submit" style="background:#b45309;color:white;border:0;border-radius:9px;padding:12px;font-weight:700">Submit Damage Report</button><p id="damageMessage" role="status"></p></form>';
      const form=$("publicDamageForm");
      form.onsubmit=async e=>{
        e.preventDefault();const data=Object.fromEntries(new FormData(form).entries());
        const reference="DMG-"+Date.now().toString(36).toUpperCase()+"-"+Math.random().toString(36).slice(2,6).toUpperCase();
        const submitButton=form.querySelector('button[type="submit"]');submitButton.disabled=true;submitButton.textContent="Submitting report…";
        let photoPath=null;
        try{
          photoPath=await uploadDamageEvidence(form.elements.damage_photo.files[0],reference);
          const payload={reference,product_id:p.id,sku:p.sku,item_name:p.name,department:p.department||"",department_id:p.department_id||null,location:p.location||"",reporter_name:data.reporter_name.trim(),reporter_id:(data.reporter_id||"").trim(),contact:data.contact.trim(),reporter_email:data.reporter_email.trim().toLowerCase(),issue_type:data.issue_type,severity:data.severity,description:data.description.trim(),photo_path:photoPath,status:"Pending"};
          const {error:reportError}=await sb.from("inventory_damage_reports").insert(payload);
          if(reportError){if(photoPath)await sb.storage.from("damage-evidence").remove([photoPath]);throw reportError;}
          const emailResult=await notifyDamageEmail("damage_created",null,reference);
          form.innerHTML='<h2>Thank you for your report.</h2><p>Your damage report has been submitted successfully. Your reference number is <b>'+esc(reference)+'</b>.</p><p>A confirmation will be sent to '+esc(data.reporter_email.trim())+'. The responsible department has been notified.</p>'+(emailResult?.errors?.length?'<p>Email delivery may be delayed. Please keep your reference number.</p>':"");
        }catch(err){$("damageMessage").textContent="Report could not be submitted: "+(err.message||String(err));submitButton.disabled=false;submitButton.textContent="Submit Damage Report";}
      };
    };
    if(p.borrowable&&available){
      $("requestButton").onclick=()=>{
        $("requestArea").innerHTML='<form id="publicRequestForm" style="display:grid;gap:10px"><h2>Item Request</h2><label>Full name<input name="requester_name" required style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><label>Student / Staff ID<input name="requester_id" required style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><label>Department / Organization<input name="department" required maxlength="160" placeholder="Enter department or organization" style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><label>Email address for request updates<input name="requester_email" type="email" required autocomplete="email" style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><label>Phone or other contact<input name="contact" required style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><label style="display:'+(Number(p.quantity)>1?'grid':'none')+';gap:6px">Quantity requested (Available: '+Number(p.quantity)+')<input name="quantity" type="number" min="1" max="'+Number(p.quantity)+'" value="1" style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><label>Purpose<textarea name="purpose" required rows="3" style="display:block;width:100%;padding:10px;box-sizing:border-box"></textarea></label><label>Checkout date<input name="checkout_date" type="date" required min="'+new Date().toISOString().slice(0,10)+'" value="'+new Date().toISOString().slice(0,10)+'" style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><label>Expected return date<input name="return_date" type="date" required min="'+new Date().toISOString().slice(0,10)+'" style="display:block;width:100%;padding:10px;box-sizing:border-box"></label><label>Additional notes<textarea name="notes" rows="2" style="display:block;width:100%;padding:10px;box-sizing:border-box"></textarea></label><fieldset style="border:1px solid #cbd9e8;border-radius:10px;padding:12px;display:grid;gap:10px"><legend style="font-weight:800;padding:0 5px">Responsibility Agreement</legend><p style="margin:0;font-size:13px;line-height:1.55;color:#526984">I acknowledge that I am responsible for the item(s) issued to me. I will use them carefully and return them by the agreed due date in the condition received, except for normal wear and tear. I understand I may be held responsible, in accordance with applicable college policies, for damage, loss, missing parts, or failure to return the item(s).</p><label style="display:flex;gap:9px;align-items:flex-start;font-size:13px"><input type="checkbox" name="responsibility_acknowledged" value="yes" required style="margin-top:3px">I have read and agree to this responsibility statement.</label><div style="display:grid;gap:7px"><label style="font-weight:600">Handwritten signature</label><canvas data-signature-pad width="600" height="160" aria-label="Draw your signature here" style="display:block;width:100%;height:130px;background:white;border:1px solid #b9c9dc;border-radius:8px;touch-action:none;cursor:crosshair"></canvas><input type="hidden" name="electronic_signature" required><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><small style="color:#647994">Sign above using your finger, stylus, or mouse.</small><button type="button" data-clear-signature style="border:1px solid #cbd9e8;background:white;border-radius:7px;padding:7px 11px">Clear signature</button></div></div></fieldset><button type="submit" style="background:#4f8cff;color:white;border:0;border-radius:9px;padding:12px;font-weight:700">Submit Request</button><p id="requestMessage" role="status"></p></form>';
        const form=$("publicRequestForm");
        initSignaturePad(form);
        form.onsubmit=async e=>{
          e.preventDefault();const data=Object.fromEntries(new FormData(form).entries());
          if(data.responsibility_acknowledged!=="yes"){$("requestMessage").textContent="Please acknowledge the responsibility agreement.";return;}if(!data.electronic_signature||!data.electronic_signature.startsWith("data:image/png;base64,")){$("requestMessage").textContent="Please draw your signature in the signature box.";return;}if(data.return_date<data.checkout_date){$("requestMessage").textContent="Return date must be on or after the checkout date.";return;}if(!Number.isInteger(Number(data.quantity||1))||Number(data.quantity||1)<1||Number(data.quantity||1)>Number(p.quantity)){$("requestMessage").textContent="Choose a valid quantity within the available stock.";return;}
          const reference="REQ-"+Date.now().toString(36).toUpperCase()+"-"+Math.random().toString(36).slice(2,6).toUpperCase();
          const payload={reference,product_id:p.id,sku:p.sku,item_name:p.name,requester_name:data.requester_name.trim(),requester_id:data.requester_id.trim(),requester_email:data.requester_email.trim().toLowerCase(),department:data.department.trim(),contact:data.contact.trim(),purpose:data.purpose.trim(),checkout_date:data.checkout_date,return_date:data.return_date,quantity:Math.max(1,Math.min(Number(p.quantity),Number(data.quantity||1))),notes:appendResponsibilityAgreement((data.notes||"").trim(),data.electronic_signature),status:"Pending"};
          const {error:submitError}=await sb.from("inventory_requests").insert(payload);
          if(submitError){$("requestMessage").textContent="Request could not be submitted: "+submitError.message;return;}
          await notifyRequestEmail("request_created",null,reference);
           form.innerHTML='<h2>Request submitted</h2><p>Your request reference is <b>'+esc(reference)+'</b>. A confirmation and future status updates will be sent to your email.</p>';
        };
      };
    }
  }

  async function publicCatalog(){
    document.body.innerHTML='<main id="publicCatalog" style="max-width:1180px;margin:0 auto;padding:22px 16px 50px;color:#172b46;font:15px system-ui"><header style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:22px"><div><div style="font-weight:900;letter-spacing:.04em;color:#2465b7">YOURSTOCKS</div><small style="color:#647994;font-weight:700;letter-spacing:.12em">STUDENT LIFE · PUBLIC INVENTORY</small></div><span style="font-size:12px;color:#647994">No account required</span></header><section style="background:linear-gradient(130deg,#e5f1ff,#f8fbff);border:1px solid #d8e5f3;border-radius:18px;padding:24px;margin-bottom:20px"><h1 style="margin:0 0 8px;font-size:clamp(25px,5vw,36px)">Browse Inventory</h1><p style="margin:0;color:#526984;line-height:1.55">Explore equipment by category, view item details, and request available items.</p></section><div style="display:grid;grid-template-columns:1fr;gap:12px;margin-bottom:16px"><input id="catalogSearch" type="search" placeholder="Search items, SKU or description…" style="width:100%;box-sizing:border-box;padding:13px 14px;border:1px solid #d8e5f3;border-radius:11px;font:inherit"><div id="catalogCategories" style="display:flex;gap:8px;overflow:auto;padding:2px 0 8px"></div></div><div id="catalogStatus" style="color:#647994;padding:16px 0">Loading public inventory…</div><div id="catalogGroups"></div><section id="catalogRequestPanel" style="display:none;margin-top:26px;background:#f8fbff;border:1px solid #d8e5f3;border-radius:16px;padding:18px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><h2 style="margin:0 0 4px">Your selected items</h2><p style="margin:0;color:#647994;font-size:13px">Submit one request for all selected items.</p></div><b id="catalogSelectedCount">0 selected</b></div><div id="catalogSelectedItems" style="display:grid;gap:8px;margin:14px 0"></div><form id="catalogRequestForm" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px"><label style="display:grid;gap:6px">Full name<input name="requester_name" required maxlength="120" style="padding:11px;border:1px solid #cbd9e8;border-radius:8px"></label><label style="display:grid;gap:6px">Student / Staff ID<input name="requester_id" required maxlength="80" style="padding:11px;border:1px solid #cbd9e8;border-radius:8px"></label><label style="display:grid;gap:6px">Department / Organization<input name="department" required maxlength="160" placeholder="Your department or organization" style="padding:11px;border:1px solid #cbd9e8;border-radius:8px"></label><label style="display:grid;gap:6px">Email address for request updates<input name="requester_email" type="email" required autocomplete="email" style="padding:11px;border:1px solid #cbd9e8;border-radius:8px"></label><label style="display:grid;gap:6px">Phone or other contact<input name="contact" required maxlength="160" style="padding:11px;border:1px solid #cbd9e8;border-radius:8px"></label><label style="display:grid;gap:6px">Checkout date<input name="checkout_date" type="date" required style="padding:11px;border:1px solid #cbd9e8;border-radius:8px"></label><label style="display:grid;gap:6px">Expected return date<input name="return_date" type="date" required style="padding:11px;border:1px solid #cbd9e8;border-radius:8px"></label><label style="display:grid;gap:6px;grid-column:1/-1">Purpose<textarea name="purpose" required rows="3" style="padding:11px;border:1px solid #cbd9e8;border-radius:8px"></textarea></label><label style="display:grid;gap:6px;grid-column:1/-1">Additional notes (optional)<textarea name="notes" rows="2" style="padding:11px;border:1px solid #cbd9e8;border-radius:8px"></textarea></label><fieldset style="grid-column:1/-1;border:1px solid #cbd9e8;border-radius:10px;padding:14px;display:grid;gap:10px"><legend style="font-weight:800;padding:0 5px">Responsibility Agreement</legend><p style="margin:0;color:#526984;font-size:13px;line-height:1.6">I acknowledge that I am responsible for the item(s) issued to me. I will use them carefully and return them by the agreed due date in the condition received, except for normal wear and tear. I understand I may be held responsible, in accordance with applicable college policies, for damage, loss, missing parts, or failure to return the item(s).</p><label style="display:flex;gap:9px;align-items:flex-start;font-size:13px"><input type="checkbox" name="responsibility_acknowledged" value="yes" required style="margin-top:3px">I have read and agree to this responsibility statement.</label><div style="display:grid;gap:7px"><label style="font-weight:600">Handwritten signature</label><canvas data-signature-pad width="600" height="160" aria-label="Draw your signature here" style="display:block;width:100%;height:130px;background:white;border:1px solid #b9c9dc;border-radius:8px;touch-action:none;cursor:crosshair"></canvas><input type="hidden" name="electronic_signature" required><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><small style="color:#647994">Sign above using your finger, stylus, or mouse.</small><button type="button" data-clear-signature style="border:1px solid #cbd9e8;background:white;border-radius:7px;padding:7px 11px">Clear signature</button></div></div></fieldset><button type="submit" style="grid-column:1/-1;background:#3978d8;color:white;border:0;border-radius:9px;padding:14px;font-weight:800;font-size:15px">Submit Item Request</button><p id="catalogRequestMessage" role="status" style="grid-column:1/-1;margin:0"></p></form></section><footer style="margin-top:30px;padding-top:16px;border-top:1px solid #d8e5f3;color:#647994;font-size:12px">YOURSTOCKS · Office Item & Equipment Tracking</footer></main>';
    const root=$("publicCatalog"),status=$("catalogStatus"),groups=$("catalogGroups"),search=$("catalogSearch"),chips=$("catalogCategories");
    const today=new Date().toISOString().slice(0,10);
    const form=$("catalogRequestForm");initSignaturePad(form);form.querySelector('[name="checkout_date"]').min=today;form.querySelector('[name="checkout_date"]').value=today;form.querySelector('[name="return_date"]').min=today;form.querySelector('[name="return_date"]').value=today;
    const {data:items,error}=await sb.from("inventory_products").select("id,name,sku,category,department,department_id,location,quantity,condition,description,borrowable,maintenance_status,image_path,public_visible").eq("public_visible",true).eq("borrowable",true).gt("quantity",0).order("category").order("name");
    if(error){status.textContent="Inventory could not be loaded. Please try again later.";console.error(error);return;}
    const inventory=items||[],selected=new Map();let activeCategory="All";
    const isAvailable=p=>Number(p.quantity)>0&&p.maintenance_status!=="Under Technical Repair";
    const photo=p=>photoUrl(p);
    const buttonStyle="border:1px solid #d8e5f3;background:white;color:#315477;border-radius:999px;padding:8px 13px;font-weight:700;white-space:nowrap;cursor:pointer";
    function renderChips(){
      const cats=["All",...new Set(inventory.map(p=>p.category).filter(Boolean))];
      chips.innerHTML=cats.map(c=>'<button type="button" data-category="'+esc(c)+'" style="'+buttonStyle+';'+(activeCategory===c?'background:#3978d8;color:white;border-color:#3978d8':'')+'">'+esc(c)+(c==="All"?'':' · '+inventory.filter(p=>p.category===c).length)+'</button>').join("");
    }
    function render(){
      const term=search.value.trim().toLowerCase();
      const visible=inventory.filter(p=>(activeCategory==="All"||p.category===activeCategory)&&(!term||[p.name,p.sku,p.description,p.department,p.location].some(v=>String(v||"").toLowerCase().includes(term))));
      if(!visible.length){groups.innerHTML='<div style="padding:28px;text-align:center;border:1px dashed #cbd9e8;border-radius:12px;color:#647994">No matching inventory items found.</div>';return;}
      const categories=[...new Set(visible.map(p=>p.category||"Uncategorized"))];
      groups.innerHTML=categories.map(category=>{
        const rows=visible.filter(p=>(p.category||"Uncategorized")===category);
        return '<section style="margin:22px 0"><div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px"><h2 style="font-size:19px;margin:0">'+esc(category)+'</h2><span style="font-size:12px;color:#647994">'+rows.length+' item'+(rows.length===1?'':'s')+'</span></div><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,245px),1fr));gap:14px">'+rows.map(p=>{
          const available=isAvailable(p),canRequest=available&&p.borrowable,selectedNow=selected.has(p.id),img=photo(p);
          return '<article style="display:flex;flex-direction:column;overflow:hidden;background:white;border:1px solid #d8e5f3;border-radius:14px;box-shadow:0 5px 18px #3154770b"><div style="height:165px;background:#edf5ff;display:grid;place-items:center;overflow:hidden">'+(img?'<img src="'+esc(img)+'" alt="'+esc(p.name)+'" style="width:100%;height:100%;object-fit:cover">':'<span style="color:#8296b0;font-size:38px">◇</span>')+'</div><div style="padding:14px;display:flex;flex-direction:column;gap:8px;flex:1"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:15px">'+esc(p.name)+'</b><span style="font-size:10px;font-weight:800;color:'+(available?'#16845c':'#a45a12')+';background:'+(available?'#e8f8f0':'#fff3df')+';padding:5px 7px;border-radius:99px;white-space:nowrap">'+(available?'Available':'Unavailable')+'</span></div><small style="color:#647994">'+esc(p.sku)+' · '+esc(p.condition||"Condition not recorded")+'</small><p style="margin:0;color:#526984;font-size:13px;line-height:1.5">'+esc(p.description||"No description provided.")+'</p><small style="color:#8296b0">'+esc(p.department||"Student Life")+(p.location?' · '+esc(p.location):'')+'</small><div style="display:flex;gap:8px;margin-top:auto;padding-top:8px"><a href="?item='+encodeURIComponent(p.sku)+'" style="flex:1;text-align:center;text-decoration:none;padding:10px;border:1px solid #cbd9e8;border-radius:8px;color:#315477;font-weight:700;font-size:12px">View details</a>'+(canRequest?'<button type="button" data-select-item="'+esc(p.id)+'" style="flex:1;border:0;border-radius:8px;padding:10px;background:'+(selectedNow?'#dcecff':'#3978d8')+';color:'+(selectedNow?'#245b9d':'white')+';font-weight:800;font-size:12px">'+(selectedNow?'Selected ✓':'＋ Request')+'</button>':'<span style="flex:1;text-align:center;padding:10px;border-radius:8px;background:#f1f5f9;color:#8292a8;font-size:12px">Not requestable</span>')+'</div><button type="button" data-report-item="'+esc(p.sku)+'" style="align-self:flex-start;border:0;background:transparent;color:#a45a12;font-size:12px;font-weight:700;padding:4px 0">⚑ File an item report</button></div></article>';
        }).join("")+'</div></section>';
      }).join("");
    }
    function renderSelected(){
      const panel=$("catalogRequestPanel"),list=$("catalogSelectedItems"),count=$("catalogSelectedCount");
      panel.style.display=selected.size?"block":"none";count.textContent=selected.size+" selected";
      list.innerHTML=[...selected.values()].map(p=>'<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 11px;background:white;border:1px solid #d8e5f3;border-radius:8px"><span><b>'+esc(p.name)+'</b><small style="display:block;color:#647994">'+esc(p.sku)+'</small></span><button type="button" data-remove-item="'+esc(p.id)+'" style="border:0;background:transparent;color:#b45309;font-weight:700">Remove</button></div>').join("");
    }
    chips.onclick=e=>{const b=e.target.closest("[data-category]");if(!b)return;activeCategory=b.dataset.category;renderChips();render();};
    groups.onclick=e=>{
      const add=e.target.closest("[data-select-item]");if(add){const p=inventory.find(x=>x.id===add.dataset.selectItem);if(!p)return;if(selected.has(p.id))selected.delete(p.id);else if(isAvailable(p)&&p.borrowable)selected.set(p.id,p);render();renderSelected();return;}
      const report=e.target.closest("[data-report-item]");if(report)location.href="?item="+encodeURIComponent(report.dataset.reportItem);
    };
    $("catalogSelectedItems").onclick=e=>{const b=e.target.closest("[data-remove-item]");if(!b)return;selected.delete(b.dataset.removeItem);render();renderSelected();};
    search.oninput=render;
    form.onsubmit=async e=>{
      e.preventDefault();const message=$("catalogRequestMessage");
      if(!selected.size){message.textContent="Select at least one available item.";return;}
      const data=Object.fromEntries(new FormData(form).entries());
      if(data.responsibility_acknowledged!=="yes"){message.textContent="Please acknowledge the responsibility agreement.";return;}if(!data.electronic_signature||!data.electronic_signature.startsWith("data:image/png;base64,")){message.textContent="Please draw your signature in the signature box.";return;}if(data.return_date<data.checkout_date){message.textContent="Return date must be on or after the checkout date.";return;}
      const batch="REQ-"+Date.now().toString(36).toUpperCase()+"-"+Math.random().toString(36).slice(2,6).toUpperCase();
      const chosen=[...selected.values()];
      const payload=chosen.map((p,i)=>({reference:batch+"-"+String(i+1).padStart(2,"0"),product_id:p.id,sku:p.sku,item_name:p.name,requester_name:data.requester_name.trim(),requester_id:data.requester_id.trim(),requester_email:data.requester_email.trim().toLowerCase(),department:data.department.trim(),contact:data.contact.trim(),purpose:data.purpose.trim(),checkout_date:data.checkout_date,return_date:data.return_date,notes:appendResponsibilityAgreement([data.notes.trim(),"Public catalog batch: "+batch].filter(Boolean).join(" · "),data.electronic_signature),status:"Pending",department_id:p.department_id||null}));
      message.textContent="Submitting your request…";
      const {error:submitError}=await sb.from("inventory_requests").insert(payload);
      if(submitError){message.textContent="Request could not be submitted: "+submitError.message;return;}
      await notifyRequestEmail("request_created",null,batch);
      form.innerHTML='<div style="grid-column:1/-1;padding:16px;background:#e8f8f0;border:1px solid #b8e6d0;border-radius:10px"><h2 style="margin:0 0 8px;color:#176b4d">Request submitted successfully</h2><p style="margin:0 0 8px">Your batch reference is <b>'+esc(batch)+'</b>. A confirmation and future status updates will be sent to your email. The administrator will review each selected item.</p><p style="margin:0;font-size:13px">Items: '+chosen.map(p=>esc(p.name)).join(", ")+'</p></div>';
      selected.clear();renderSelected();
    };
    status.textContent=inventory.length+" public item"+(inventory.length===1?"":"s")+" · "+inventory.filter(isAvailable).length+" currently available";
    renderChips();render();renderSelected();
  }


  const masterQrButton=$("publicCatalogQr");
  if(masterQrButton)masterQrButton.onclick=()=>{
    const modal=$("publicCatalogQrModal"),holder=$("publicCatalogQrCode"),url=location.origin+location.pathname+"?catalog=1";
    holder.innerHTML="";
    if(typeof window.QRCode==="undefined"){holder.textContent="QR generator is loading. Please try again.";return;}
    new window.QRCode(holder,{text:url,width:220,height:220,correctLevel:window.QRCode.CorrectLevel?window.QRCode.CorrectLevel.M:undefined});
    modal.classList.add("open");
  };
  $("closePublicCatalogQr")?.addEventListener("click",()=>$("publicCatalogQrModal").classList.remove("open"));
  $("printPublicCatalogQr")?.addEventListener("click",()=>{document.body.classList.add("public-catalog-qr-print");window.print();setTimeout(()=>document.body.classList.remove("public-catalog-qr-print"),500);});
  $("copyPublicCatalogLink")?.addEventListener("click",async()=>{
    const url=location.origin+location.pathname+"?catalog=1";
    try{await navigator.clipboard.writeText(url);$("copyPublicCatalogLink").textContent="Copied!";}
    catch(e){window.prompt("Copy the public inventory link:",url);}
  });

  const params=new URLSearchParams(location.search);
  if(params.get("catalog")==="1"){publicCatalog().catch(e=>{document.body.innerHTML="<main style=\"padding:24px;font:16px system-ui\">Public inventory could not be loaded. Please refresh and try again.</main>";console.error(e);});return;}
  const item=new URLSearchParams(location.search).get("item");
  if(item){publicView(item);return;}
  showLogin();const inviteLink=/type=(invite|recovery)/i.test(location.hash+" "+location.search)||new URLSearchParams(location.search).has("code");sb.auth.getSession().then(({data})=>{if(data.session){if(inviteLink)showSetPassword();else start().catch(e=>msg(e.message,true));}});
})();