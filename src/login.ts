export function loginPage(error = '') {
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sign in · Ledger</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100svh;display:grid;place-items:center;background:#fafafa;color:#191919;font:16px system-ui}
main{width:min(92%,400px);background:white;border:1px solid #e8e8e8;border-radius:20px;padding:clamp(22px,6vw,40px)}
strong{font-size:30px;letter-spacing:-2px}
h1{font-size:21px;margin:32px 0 24px}
label{display:block;font-size:14px;font-weight:500;margin-top:18px}
input,button{width:100%;padding:12px;border:1px solid #ccc;border-radius:9px;margin-top:7px;font:16px system-ui}
button{color:white;background:#191919;border:none;margin-top:26px;cursor:pointer}
.divider{display:flex;align-items:center;gap:12px;color:#737373;font-size:13px;margin:20px 0}
.divider:before,.divider:after{content:"";height:1px;background:#e8e8e8;flex:1}
a{display:flex;align-items:center;justify-content:center;gap:9px;padding:12px;border:1px solid #ccc;border-radius:9px;color:inherit;text-decoration:none}
a:hover{background:#fafafa}
button:hover{background:#333}
p{color:#a12727;font-size:14px}
</style></head>
<body><main><strong>ledger.</strong><h1>Sign in to your workspace</h1>
<form method="post" action="/login">
<label>Email<input name="email" type="email" autocomplete="username" required maxlength="254"></label>
<label>Password<input name="password" type="password" autocomplete="current-password" required maxlength="256"></label>
${error ? `<p role="alert">${error}</p>` : ''}
<button>Log in by email</button></form>
<div class="divider">or</div>
<a href="/login/cloudflare"><svg aria-hidden="true" width="23" height="18" viewBox="0 0 24 18">
<path fill="#f48120" d="M1 15a4 4 0 0 1 3-4 3 3 0 0 1 4-4 6 6 0 0 1 12 2l-3 6Z"/>
<path fill="#faad3f" d="M18 15l2-5a4 4 0 0 1 4 5Z"/></svg>Log in with Cloudflare</a></main></body></html>`;
}
