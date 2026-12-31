// Infrastructure and expired-session pages can return HTML even for API requests.
// Never expose their markup or a JSON parser exception to the user.
export async function readApiResponse(response:Response){
 const contentType=response.headers.get('content-type')||'';
 if(!contentType.includes('application/json')){
  if(response.redirected||response.status===401||response.status===403)throw new Error('Your session could not be verified. Refresh the page and sign in again.');
  throw new Error('The server returned an unexpected response. Refresh the page and try again. If you just saved a new password, try signing in with it before requesting another reset.');
 }
 try{return await response.json();}catch{throw new Error('The server response was incomplete. Please refresh the page and try again.');}
}
