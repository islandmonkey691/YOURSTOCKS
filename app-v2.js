(() => {
  const SUPABASE_URL = "https://siymmtkkasurzjzxcwxm.supabase.co";
  const SUPABASE_KEY = "sb_publishable_e0H_St5IBFuUCjhCtx0hHw_nv7nZk6N";
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const state = p => Number(p.quantity) < 1 ? "Unavailable" : "Available";
  let products = [], categories = [], departments = [], locations = [], profile = null;
  const msg = (s, bad=false) => { const el=$("loginError"); if(el){el.textContent=s;el.style.color=bad?"#ff8f8f":"#69dca8";} };
  function showLogin(){
    $("loginGate").style.display="grid"; $("appShell").style.display="none";
    $("loginForm").innerHTML = '<div class="brand"><i>Y</i> YOURSTOCKS</div><h1>Administrator sign in</h1><p>Use your authorized email account.</p><label>Email address<input id="authEmail" type="email" autocomplete="email" required placeholder="name@example.com"></label><label>Password<input id="authPassword" type="password" autocomplete="current-password" required minlength="8" placeholder="Password"></label><button class="primary" type="submit">Sign in</button><button id="signupButton" class="secondary" type="button">Create administrator account</button><small id="loginError" class="login-error"></small><small class="login-note">Public QR item pages do not require sign-in.</small>';
    $("loginForm").onsubmit=async e=>{e.preventDefault();const {error}=await sb.auth.signInWithPassword({email:$("authEmail").value.trim(),password:$("authPassword").value});if(error)msg(error.message,true);else await start();};
    $("signupButton").onclick=async()=>{const email=$("authEmail").value.trim(),password=$("authPassword").value;if(!email||!password)return msg("Enter your email and a password first.",true);if(email.toLowerCase()!=="stepmara@comfsm.edu.fm")return msg("Administrator registration is restricted to the approved email.",true);const {error}=await sb.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});msg(error?error.message:"Registration submitted. Check your email to confirm the account.");};
  }
  async function loadData(){
    const [p,c,d,l]=await Promise.all([
      sb.from("inventory_products").select("*").order("created_at",{ascending:false}),
      sb.from("inventory_categories").select("name").order("name"),
      sb.from("inventory_departments").select("name").order("name"),
      sb.from("inventory_locations").select("name").order("name")
    ]);
    for(const r of [p,c,d,l])if(r.error)throw r.error;
    products=p.data||[];categories=[...new Set(["Electronics","Equipment","Assets","Furniture","Supplies","Vehicles","Tools","Office Supplies","Appliances",...(c.data||[]).map(x=>x.name)])];departments=(d.data||[]).map(x=>x.name);locations=(l.data||[]).map(x=>x.name);
  }
  async function start(){
    const {data:{user}}=await sb.auth.getUser();if(!user)return showLogin();
    const {data,error}=await sb.from("inventory_profiles").select("role,email").eq("user_id",user.id).maybeSingle();
    if(error||!data||data.role!=="admin"){await sb.auth.signOut();showLogin();msg("This account is not authorized as an administrator.",true);return;}
    profile=data; $("loginGate").style.display="none";$("appShell").style.display="";
    document.querySelector(".profile").innerHTML="● &nbsp; "+esc(user.email)+"<br><small>Administrator</small>";
    await loadData();render();
  }
  function render(){
    $("total").textContent=products.length;
    $("value").textContent=new Intl.NumberFormat(undefined,{style:"currency",currency:"USD"}).format(products.reduce((a,p)=>a+Number(p.unit_cost||0)*Number(p.quantity||0),0));
    $("in").textContent="—";$("out").textContent="—";
    $("low").innerHTML=products.filter(p=>Number(p.quantity)<=Number(p.reorder_level)).map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+esc(p.sku)+'</td><td>'+esc(p.location)+'</td><td>'+p.quantity+'</td><td>'+state(p)+'</td></tr>').join("")||'<tr><td colspan="5">No low-stock items.</td></tr>';
    $("rows").innerHTML=products.map(p=>'<tr><td>'+esc(p.name)+'</td><td>'+esc(p.sku)+'</td><td>'+esc(p.category)+'</td><td>'+esc(p.department)+'</td><td>'+esc(p.location)+'</td><td>'+p.quantity+'</td><td>'+state(p)+'</td><td><button class="link" data-qr="'+p.id+'">QR</button></td><td><button class="link" data-edit="'+p.id+'">Edit</button></td></tr>').join("");
    document.querySelectorAll("[data-qr]").forEach(b=>b.onclick=()=>showQr(b.dataset.qr));
    document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>edit(b.dataset.edit));
    $("activity").innerHTML="<p>Shared inventory connected.</p>";
    $("cats").innerHTML=categories.map(c=>'<div class="catline"><span>'+esc(c)+'</span><b>'+products.filter(p=>p.category===c).length+' assets</b></div>').join("");
    $("overview").innerHTML='<p>'+products.length+' separate asset records in the shared database.</p>';
    $("categoryOptions").innerHTML=categories.map(x=>'<option value="'+esc(x)+'">').join("");
    $("departmentOptions").innerHTML=departments.map(x=>'<option value="'+esc(x)+'">').join("");
    $("locationOptions").innerHTML=locations.map(x=>'<option value="'+esc(x)+'">').join("");
    $("catlist").innerHTML=categories.map(x=>'<div class="catline">'+esc(x)+'</div>').join("");
    $("loclist").innerHTML=locations.map(x=>'<div class="catline">'+esc(x)+'</div>').join("");
    $("summary").textContent=products.length+" separately tracked assets · Shared Supabase inventory.";
  }
  function categoryCode(category){
    const words=String(category||"").normalize("NFKD").replace(/[\\u0300-\\u036f]/g,"").toUpperCase().match(/[A-Z0-9]+/g)||[];
    const joined=words.join(" ");
    if(/ELECTRONIC|COMPUTER/.test(joined))return "EL";
    if(joined==="EQUIPMENT")return "EQ";
    if(joined==="ASSET"||joined==="ASSETS")return "AST";
    if(joined==="FURNITURE")return "FUR";
    if(joined==="SUPPLY"||joined==="SUPPLIES")return "SUP";
    if(joined==="VEHICLE"||joined==="VEHICLES")return "VEH";
    if(joined==="TOOL"||joined==="TOOLS")return "TLS";
    if(joined==="OFFICE SUPPLY"||joined==="OFFICE SUPPLIES")return "OS";
    if(joined==="APPLIANCE"||joined==="APPLIANCES")return "APP";
    if(!words.length)return "MISC";
    return (words.length>1?words.map(w=>w[0]).join(""):words[0].slice(0,4)).slice(0,6);
  }
  async function nextSkus(category,count){
    const code=categoryCode(category),prefix="SL-"+code+"-";
    const {data,error}=await sb.from("inventory_products").select("sku").eq("category",category).like("sku",prefix+"%");
    if(error)throw error;
    const used=new Set((data||[]).map(x=>Number(String(x.sku).slice(prefix.length))).filter(n=>Number.isSafeInteger(n)&&n>0));
    const result=[];let candidate=1;
    while(result.length<count){if(!used.has(candidate)){result.push(prefix+String(candidate).padStart(3,"0"));used.add(candidate);}candidate++;}
    return result;
  }
  function showQr(id){const p=products.find(x=>x.id===id);if(!p)return;$("qrname").textContent=p.name;$("qrsku").textContent=p.sku;$("qrcode").innerHTML="";const url=location.origin+location.pathname+"?item="+encodeURIComponent(p.sku);new QRCode($("qrcode"),{text:url,width:190,height:190});$("qrmodal").classList.add("open");}
  function edit(id){const p=products.find(x=>x.id===id);if(!p)return;$("productForm").reset();$("pid").value=p.id;$("formtitle").textContent="Edit Asset";$("name").value=p.name;$("sku").value=p.sku;$("category").value=p.category;$("department").value=p.department||"";$("location").value=p.location;$("qty").value=p.quantity;$("reorder").value=p.reorder_level;$("cost").value=p.unit_cost;$("condition").value=p.condition;$("description").value=p.description||"";$("borrowable").checked=p.borrowable;$("serialNumber").value=p.serial_number||"";$("bulkCount").value=1;$("bulkCount").disabled=true;$("modal").classList.add("open");}
  function openAdd(){ $("productForm").reset();$("pid").value="";$("formtitle").textContent="Add Assets";$("sku").value="Auto-generated";$("bulkCount").disabled=false;$("bulkCount").value=1;$("serialNumber").value="";$("modal").classList.add("open");}
  $("add").onclick=openAdd;$("cancel").onclick=()=>$("modal").classList.remove("open");$("closeqr").onclick=()=>$("qrmodal").classList.remove("open");
  $("productForm").onsubmit=async e=>{
    e.preventDefault();
    const id=$("pid").value, name=$("name").value.trim(), category=$("category").value.trim(), department=$("department").value.trim(), locationName=$("location").value.trim()||"Main Warehouse", count=Math.max(1,Math.min(100,Number($("bulkCount").value)||1));
    const base={name,category,department,location:locationName,reorder_level:Number($("reorder").value)||0,unit_cost:Number($("cost").value)||0,condition:$("condition").value,description:$("description").value.trim(),borrowable:$("borrowable").checked,public_visible:true,quantity:1};
    try{
      if(id){
        const {error}=await sb.from("inventory_products").update({...base,serial_number:$("serialNumber").value.trim(),sku:$("sku").value.trim()}).eq("id",id);if(error)throw error;
      }else{
        const skus=await nextSkus(category,count);const rows=Array.from({length:count},(_,i)=>({...base,sku:skus[i],serial_number:count===1?$("serialNumber").value.trim():"",quantity:1,name:count===1?name:name+" #"+String(i+1).padStart(2,"0")}));
        const {error}=await sb.from("inventory_products").insert(rows);if(error)throw error;
      }
      for(const [table,value] of [["inventory_categories",category],["inventory_departments",department],["inventory_locations",locationName]])if(value){const {error}=await sb.from(table).upsert({name:value},{onConflict:"name"});if(error)console.warn(error.message);}
      $("modal").classList.remove("open");await loadData();render();alert(id?"Asset updated.":"Created "+count+" separate asset record(s), each with its own SKU and QR code.");
    }catch(err){alert("Could not save asset: "+err.message);}
  };
  $("logout").onclick=async()=>{await sb.auth.signOut();location.reload();};
  document.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>{document.querySelectorAll(".page").forEach(x=>x.classList.toggle("show",x.id===b.dataset.page));document.querySelectorAll(".nav").forEach(x=>x.classList.toggle("active",x===b));$("crumb").textContent=b.dataset.page[0].toUpperCase()+b.dataset.page.slice(1);});
  $("menu").onclick=()=>$("side").classList.toggle("open");
  $("export").onclick=()=>{const head=["Name","SKU","Serial Number","Category","Department","Location","Quantity","Condition","Description"];const rows=products.map(p=>[p.name,p.sku,p.serial_number,p.category,p.department,p.location,p.quantity,p.condition,p.description]);const csv=[head,...rows].map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="yourstocks-assets.csv";a.click();URL.revokeObjectURL(a.href);};
  async function publicView(skuValue){
    document.body.innerHTML='<main style="max-width:680px;margin:30px auto;padding:20px;color:#edf3ff;font:16px system-ui"><h1>YOURSTOCKS · PUBLIC ITEM LOOKUP</h1><p>Loading item details…</p></main>';
    const {data:p,error}=await sb.from("inventory_products").select("name,sku,serial_number,category,department,location,quantity,condition,description,borrowable").eq("sku",skuValue).eq("public_visible",true).maybeSingle();
    const main=document.querySelector("main");if(error||!p){main.innerHTML="<h1>Item not found</h1><p>Check the QR code or contact the inventory administrator.</p>";return;}
    main.innerHTML='<section style="background:#101b2c;border:1px solid #24344b;border-radius:15px;padding:22px"><h1>'+esc(p.name)+'</h1><p>'+esc(p.description||"No description provided.")+'</p><p><b>SKU:</b> '+esc(p.sku)+'</p><p><b>Serial Number:</b> '+esc(p.serial_number||"Not recorded")+'</p><p><b>Category:</b> '+esc(p.category)+'</p><p><b>Department:</b> '+esc(p.department)+'</p><p><b>Location:</b> '+esc(p.location)+'</p><p><b>Condition:</b> '+esc(p.condition)+'</p><p><b>Status:</b> '+(Number(p.quantity)>0?"Available":"Not available for sign-out")+'</p><p>YOURSTOCKS · Office Item & Equipment Tracking</p></section>';
  }
  const item=new URLSearchParams(location.search).get("item");
  if(item){publicView(item);return;}
  showLogin();sb.auth.getSession().then(({data})=>{if(data.session)start().catch(e=>msg(e.message,true));});
})();