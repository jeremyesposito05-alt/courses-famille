"""Local, offline fixture for the beta UI. Requires Python Playwright and Chromium."""
import functools
import http.server
import os
from pathlib import Path
import subprocess
import tempfile
import threading

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SDK = r"""
export function initializeApp(){return {}}
export function getAuth(){return {currentUser:null}}
export const browserSessionPersistence={};
export async function setPersistence(){}
export function initializeFirestore(){return {}}
export function memoryLocalCache(){return {}}
export function doc(_, ...path){return path}
export const collection=doc;
export function onAuthStateChanged(auth, callback){
  auth.callback=callback; queueMicrotask(()=>callback(auth.currentUser)); return ()=>{};
}
export async function createUserWithEmailAndPassword(auth,email){
  if(email==='deja@example.invalid')throw {code:'auth/email-already-in-use'};
  auth.currentUser={uid:'local-fixture',email};auth.callback(auth.currentUser);
}
export const signInWithEmailAndPassword=createUserWithEmailAndPassword;
export async function signOut(auth){auth.currentUser=null;auth.callback(null);}
export function onSnapshot(ref, _, next, failure){
  const member=ref.includes('members');
  const kind=new URL(location.href).searchParams.get('membership');
  if(member)next({metadata:{fromCache:true}});
  const id=setTimeout(()=>{
    if(member&&kind==='unavailable'){failure({code:'unavailable'});return;}
    const active=member&&kind==='ready';
    next({metadata:{fromCache:false},docs:ref.includes('categories')?[{id:'family',data:()=>({name:'CatégorieTrèsLonguePourTesterLePetitÉcran',color:'#32bba4',replacedBy:''})}]:[],exists:()=>active,data:()=>({active})});
  },member?250:0);
  return ()=>clearTimeout(id);
}
export async function runTransaction(_,callback){return callback({get:async()=>({exists:()=>true})})}
"""
with tempfile.TemporaryDirectory() as dist:
    subprocess.run(["node", str(ROOT / "scripts/build-preview.mjs"), dist], check=True)
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=dist)
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        origin = f"http://127.0.0.1:{server.server_port}"
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM", "/usr/bin/chromium"))
            for width, mode in [(320, "pending"), (375, "unavailable"), (390, "ready")]:
                page = browser.new_page(viewport={"width": width, "height": 844}, is_mobile=True, has_touch=True)
                errors = []
                page.on("pageerror", lambda err: errors.append(str(err)))

                def isolate(route):
                    url = route.request.url
                    if url.startswith(origin + "/"):
                        route.continue_()
                    elif url.startswith("https://www.gstatic.com/firebasejs/"):
                        route.fulfill(status=200, content_type="application/javascript",
                                      headers={"access-control-allow-origin": "*"},
                                      body=SDK if url.endswith("/firebase-app.js") else "export {};")
                    else:
                        route.abort()

                page.route("**/*", isolate)
                page.goto(f"{origin}/beta/?membership={mode}")
                page.get_by_text("Essayer sur deux iPhone").click()
                expect(page.get_by_text("Utilisez deux comptes", exact=False)).to_be_visible()
                page.get_by_role("button", name="Créer un compte").click()
                page.locator("#email").fill("deja@example.invalid")
                page.locator("#password").fill("test-local-1")
                page.locator("#confirmPassword").fill("test-local-2")
                page.locator("#submitAuth").click()
                expect(page.locator("#authMessage")).to_contain_text("identiques")
                expect(page.locator("#confirmPassword")).to_be_focused()
                page.locator("#confirmPassword").fill("test-local-1")
                page.locator("#submitAuth").click()
                expect(page.locator("#authMessage")).to_contain_text("possède déjà un compte")
                page.locator("#email").fill("nouveau@example.invalid")
                page.locator("#password").fill("test-local-1")
                page.locator("#confirmPassword").fill("test-local-1")
                page.locator("#submitAuth").click()
                expect(page.locator("#signed")).to_be_visible()
                expect(page.locator("#work")).to_be_hidden()
                if mode == "ready":
                    expect(page.locator("#family")).to_be_enabled()
                    expect(page.locator("#membershipInfo")).to_be_hidden()
                    page.locator("#family").click()
                    page.locator("#categoryOptions").click()
                    page.get_by_role("button", name="Modifier la catégorie", exact=False).click()
                    expect(page.locator("#categoryForm")).to_be_visible()
                else:
                    expect(page.locator("#family")).to_be_disabled()
                    word = "administrateur" if mode == "pending" else "Impossible de confirmer"
                    expect(page.locator("#membershipInfo")).to_contain_text(word)
                assert page.evaluate("document.documentElement.scrollWidth === innerWidth"), f"Overflow: {width}"
                page.locator("#logout").click()
                expect(page.locator("#taskPanel")).to_be_hidden()
                assert not errors, errors
                print(f"PASS {width}px: inscription, messages, accès {mode}, déconnexion")
                page.close()
            browser.close()
        server.shutdown()
