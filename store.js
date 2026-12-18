// 반디도시락 저장소 (Firebase). 선생님들이 같은 공용 암호 하나로 들어와요.
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, updatePassword, reauthenticateWithCredential, EmailAuthProvider } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, doc, setDoc, deleteDoc, collection, onSnapshot, writeBatch, deleteField } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig } from "./config.js";

const app = initializeApp(firebaseConfig), auth = getAuth(app), db = getFirestore(app);
const EMAIL = "staff@bandi-dosirak.example.com";
const fbPw = pw => { const p = pw.normalize("NFC"); return p.length >= 6 ? p : `bandi-${p}-pw`; };
const msg = e => {
  const c = e && e.code || "";
  if (c.includes("invalid-credential") || c.includes("wrong-password") || c.includes("user-not-found")) return "암호가 맞지 않아요.";
  if (c.includes("email-already-in-use")) return "이미 처음 설정을 했어요. 공용 암호로 들어오세요.";
  if (c.includes("too-many-requests")) return "여러 번 틀려서 잠시 막혔어요. 조금 뒤에 다시 해 주세요.";
  if (c.includes("network")) return "인터넷 연결을 확인해 주세요.";
  if (c.includes("permission")) return "저장 권한이 없어요. 다시 로그인해 주세요.";
  return "문제가 생겼어요. 다시 해 주세요.";
};
const wrap = p => p.catch(e => { throw new Error(msg(e)); });

export const onAuth = cb => onAuthStateChanged(auth, u => cb(!!u));
export const login = pw => wrap(signInWithEmailAndPassword(auth, EMAIL, fbPw(pw)));
export const setup = pw => wrap(createUserWithEmailAndPassword(auth, EMAIL, fbPw(pw)));
export const logout = () => signOut(auth);
export async function changePw(oldPw, newPw) {
  await wrap(reauthenticateWithCredential(auth.currentUser, EmailAuthProvider.credential(EMAIL, fbPw(oldPw))));
  await wrap(updatePassword(auth.currentUser, fbPw(newPw)));
}

let unsubs = [];
export function listen(onData, onErr) {
  unsubs.forEach(u => u()); unsubs = [];
  const err = e => onErr(msg(e));
  unsubs.push(onSnapshot(doc(db, "settings", "main"), s => onData("settings", s.exists() ? s.data() : null), err));
  unsubs.push(onSnapshot(collection(db, "students"), q => onData("students", q.docs.map(d => ({ id: d.id, ...d.data() }))), err));
  unsubs.push(onSnapshot(collection(db, "orders"), q => { const o = {}; q.docs.forEach(d => o[d.id] = d.data()); onData("orders", o); }, err));
}
export const stop = () => { unsubs.forEach(u => u()); unsubs = []; };

export const newId = () => doc(collection(db, "students")).id;
export const saveSettings = s => wrap(setDoc(doc(db, "settings", "main"), s));
export const saveStudent = st => { const { id, ...rest } = st; return wrap(setDoc(doc(db, "students", id), rest)); };
export const setOrder = (date, sid, v) => wrap(setDoc(doc(db, "orders", date), { [sid]: v }, { merge: true }));
export async function deleteStudent(id, orders) {
  const b = writeBatch(db);
  b.delete(doc(db, "students", id));
  for (const d in orders) if (id in orders[d]) b.update(doc(db, "orders", d), { [id]: deleteField() });
  await wrap(b.commit());
}
