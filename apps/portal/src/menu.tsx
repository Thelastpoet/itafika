import { useEffect } from "react";
import type * as React from "react";

import { Link } from "./ui.js";

/** The phone menu from the public website, with only the pages that this app has. */
export function Menu({
  menu,
  path,
  navigate,
}: {
  menu: React.RefObject<HTMLDialogElement | null>;
  path: string;
  navigate: (path: string) => void;
}) {
  const close = () => menu.current?.close();

  useEffect(() => {
    const close = () => menu.current?.close();
    const wide = window.matchMedia("(min-width: 641px)");
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, [menu]);

  const link = (to: string, text: string) => (
    <Link
      to={to}
      current={path === to}
      navigate={(next) => {
        close();
        navigate(next);
      }}
    >
      {text}
    </Link>
  );

  return (
    <dialog className="menu" aria-label="Menu" ref={menu}>
      <div className="site-header">
        <div className="wrap">
          <a href="/" className="name">
            Itafika
          </a>
          {/* React's autoFocus acts when the page loads, not when the menu opens. */}
          <button className="bars" type="button" aria-label="Close menu" onClick={close} ref={(button) => button?.setAttribute("autofocus", "")}>
            <i />
            <i />
          </button>
        </div>
      </div>
      <nav className="wrap" aria-label="Menu">
        <a href="/">Compare prices</a>
        {link("/contribute/zone", "Add a place")}
        {link("/contribute/provider", "Add a transporter")}
        {link("/contribute/rate", "Add a price")}
      </nav>
    </dialog>
  );
}
