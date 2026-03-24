var L='https://your-worker-name.your-account.workers.dev';

// ── Part 1: UTM parameter capture & cookie storage ──
(function(){
  var p=new URLSearchParams(location.search),
      us=p.get('utm_source'),um=p.get('utm_medium'),uc=p.get('utm_campaign'),
      ut=p.get('utm_term'),ux=p.get('utm_content'),
      ref=document.referrer||'',s=us||'',m=um||'';

  // Auto-detect source from referrer when no UTM params present
  if(!us&&!um&&!uc){
    var r=ref.toLowerCase();
    if(r.indexOf('google.')>-1){s='google';m='organic'}
    else if(r.indexOf('naver.')>-1){s='naver';m='organic'}
    else if(r.indexOf('daum.')>-1){s='daum';m='organic'}
    else if(r.indexOf('instagram.')>-1){s='instagram';m='social'}
    else if(r.indexOf('facebook.')>-1||r.indexOf('fb.')>-1){s='facebook';m='social'}
    else if(r.indexOf('linkedin.')>-1){s='linkedin';m='social'}
    else if(r.indexOf('t.co')>-1||r.indexOf('twitter.')>-1){s='twitter';m='social'}
    else if(r){s='referral';m='referral'}
  }

  // Only update cookie if new session or new referrer
  var hasNew=us||um||uc||(ref&&ref.indexOf(location.hostname)===-1);
  if(!hasNew&&document.cookie.indexOf('_lt_source=')>-1)return;

  var d=JSON.stringify({
    s:s||'',m:m||'',c:uc||'',t:ut||'',x:ux||'',
    r:ref||'',l:location.pathname,v:new Date().toISOString()
  });
  var ex=new Date();ex.setDate(ex.getDate()+30);
  document.cookie='_lt_source='+encodeURIComponent(d)+';expires='+ex.toUTCString()+';path=/;SameSite=Lax';
})();

// ── Part 2: Form submission interception ──
// Intercepts Framer form submissions and sends lead data to the API.
(function(){
  var z=0;
  var _f=window.fetch;

  function g(){
    try{
      var m=document.cookie.match(/_lt_source=([^;]+)/);
      if(m)return JSON.parse(decodeURIComponent(m[1]));
    }catch(e){}
    return {};
  }

  function q(fd){
    if(z)return;
    if(!fd.email&&!fd.name&&!fd.company)return;
    var t=g();
    var p={
      company:fd.company, name:fd.name, email:fd.email, phone:fd.phone,
      plan:'', message:fd.message,
      utm_source:t.s||'', utm_medium:t.m||'', utm_campaign:t.c||'',
      utm_term:t.t||'', utm_content:t.x||'',
      referrer:t.r||'', landing_page:t.l||'',
      form_page:location.pathname, visit_timestamp:t.v||''
    };
    z=1;
    _f.call(window,L+'/api/leads',{
      method:'POST',
      headers:{'Content-Type':'application/json'},
      body:JSON.stringify(p)
    }).catch(function(){z=0});
  }

  window.fetch=function(){
    var a=[].slice.call(arguments);
    var u=a[0]||'';
    var url=typeof u==='string'?u:(u&&u.url?u.url:'');

    // Detect Framer form submissions
    if(url.indexOf('framer.com')>-1&&url.indexOf('/submit')>-1){
      var opts=a[1]||{};
      var bd=opts.body;
      if(bd&&bd instanceof FormData){
        var fd={company:'',name:'',email:'',phone:'',message:''};

        // ── Form field mapping ──
        // Change these keys to match your Framer form's field names.
        // The keys below are the FormData field names set in Framer.
        // Example: if your form has a field named "Company Name", use that string.
        var FIELD_MAP = {
          // FormData key → lead field
          'Company':    'company',   // e.g. '회사명', 'Company Name'
          'Name':       'name',      // e.g. '성함', 'Full Name'
          'Email':      'email',     // e.g. '이메일', 'Email Address'
          'Phone':      'phone',     // e.g. '연락처', 'Phone Number'
          'Message':    'message'    // e.g. '문의 사항', 'Message'
        };

        bd.forEach(function(v,k){
          if(FIELD_MAP[k]) fd[FIELD_MAP[k]]=v;
        });

        q(fd);
      }
    }
    return _f.apply(window,a);
  };
})();
