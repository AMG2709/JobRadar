// One short synthetic request; never prints credentials, provider body or CVs.
const key=process.env.GEMINI_API_KEY?.trim(),model=process.env.GEMINI_MODEL?.trim();
if(!key||!model||!/^gemini-[a-z0-9.-]+$/.test(model)){console.log('FAIL: Missing or invalid Gemini configuration in .env.local.');process.exitCode=1;}
else try{
 const result=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify({contents:[{parts:[{text:'Reply with the word OK.'}]}],generationConfig:{maxOutputTokens:1024}}),signal:AbortSignal.timeout(30000)});
 if(result.ok)console.log('PASS: Gemini API accepted the test request.');
 else{console.log(`FAIL: Gemini HTTP ${result.status}. ${result.status===429?'Free quota or rate limit reached.':result.status===403||result.status===401?'Check API key, project access and free quota.':result.status===404?'Check GEMINI_MODEL.':'Provider unavailable or request rejected.'}`);process.exitCode=1;}
}catch{console.log('FAIL: Network error or Gemini timed out.');process.exitCode=1;}
