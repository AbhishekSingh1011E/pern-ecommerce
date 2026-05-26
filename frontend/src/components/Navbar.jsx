import { Link } from "react-router-dom";

function Navbar() {
  return (
    <nav className="bg-blue-600 text-white shadow-md">
      <div className="container mx-auto px-4 py-3 flex items-center gap-6">
        <span className="text-xl font-bold">Fullstack App</span>
        <Link to="/" className="hover:text-blue-200 transition-colors">Home</Link>
        <Link to="/users" className="hover:text-blue-200 transition-colors">Users</Link>
      </div>
    </nav>
  );
}

export default Navbar;
