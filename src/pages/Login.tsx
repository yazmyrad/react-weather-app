import { Link } from "react-router-dom";
import { loginWithGoogle } from "../api/authLinks";

export default function Login() {
  return (
    <div>
      <button onClick={loginWithGoogle}>Login via Google</button>
      <p><Link to="/">← Back to the weather</Link></p>
    </div>
  );
}
