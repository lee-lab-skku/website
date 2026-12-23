/* dcmini.js — a tiny runtime for the Lee Lab site.
 *
 * Each page is plain HTML markup inside <template id="tpl-NAME"> with a small
 * component class (registered with DC.register) that returns the values the
 * markup shows. Supported in markup:
 *   {{ path.to.value }}            text or attribute hole
 *   <sc-for list="{{ items }}" as="item">…</sc-for>
 *   <sc-if value="{{ flag }}">…</sc-if>
 *   <dc-import name="Nav" current="home"></dc-import>   child component
 *   onClick="{{ handler }}"        click handler (a function from renderVals)
 * Calling this.setState({...}) re-renders the page.
 */
(function () {
  'use strict';

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; }
    setState(patch) { Object.assign(this.state, patch); DC.schedule(); }
    renderVals() { return {}; }
  }

  const registry = {};
  // Work in an inert document so images with unfilled {{ }} src never load.
  const INERT = document.implementation.createHTMLDocument('');
  const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  const ONLY_HOLE = /^\s*\{\{\s*([^}]+?)\s*\}\}\s*$/;

  function literal(expr) {
    if (expr === 'true') return { ok: true, v: true };
    if (expr === 'false') return { ok: true, v: false };
    if (expr === 'null') return { ok: true, v: null };
    if (/^-?\d+(\.\d+)?$/.test(expr)) return { ok: true, v: Number(expr) };
    const q = expr.match(/^(['"])(.*)\1$/);
    if (q) return { ok: true, v: q[2] };
    return { ok: false };
  }

  function lookup(expr, scopes) {
    const lit = literal(expr);
    if (lit.ok) return lit.v;
    const parts = expr.split('.');
    for (let i = scopes.length - 1; i >= 0; i--) {
      const s = scopes[i];
      if (s && Object.prototype.hasOwnProperty.call(s, parts[0])) {
        let v = s[parts[0]];
        for (let k = 1; k < parts.length; k++) v = v == null ? undefined : v[parts[k]];
        return v;
      }
    }
    return undefined;
  }

  function fill(str, scopes) {
    return str.replace(HOLE, (_, e) => {
      const v = lookup(e, scopes);
      return v == null ? '' : String(v);
    });
  }

  function camel(name) { return name.replace(/-([a-z])/g, (_, c) => c.toUpperCase()); }

  function renderComponent(name, props) {
    const Cls = registry[name];
    const tpl = document.getElementById('tpl-' + name);
    if (!Cls || !tpl) return INERT.createDocumentFragment();
    let inst = DC.instances[name];
    if (!inst || DC.isChild(name)) { inst = new Cls(props); if (!DC.isChild(name)) DC.instances[name] = inst; }
    inst.props = props || {};
    const vals = inst.renderVals() || {};
    const frag = INERT.importNode(tpl.content, true);
    processChildren(frag, [vals]);
    return frag;
  }

  function processChildren(parent, scopes) {
    let node = parent.firstChild;
    while (node) {
      const next = node.nextSibling;
      processNode(node, scopes);
      node = next;
    }
  }

  function replaceWith(node, frag) { node.parentNode.replaceChild(frag, node); }

  function processNode(node, scopes) {
    if (node.nodeType === 3) {
      if (node.nodeValue.indexOf('{{') !== -1) node.nodeValue = fill(node.nodeValue, scopes);
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName.toLowerCase();

    if (tag === 'sc-for') {
      const m = (node.getAttribute('list') || '').match(ONLY_HOLE);
      const list = m ? lookup(m[1], scopes) : null;
      const as = node.getAttribute('as') || 'item';
      const out = INERT.createDocumentFragment();
      (Array.isArray(list) ? list : []).forEach((item, index) => {
        const holder = INERT.createElement('div');
        Array.from(node.childNodes).forEach((c) => holder.appendChild(c.cloneNode(true)));
        processChildren(holder, scopes.concat([{ [as]: item, index }]));
        while (holder.firstChild) out.appendChild(holder.firstChild);
      });
      replaceWith(node, out);
      return;
    }

    if (tag === 'sc-if') {
      const m = (node.getAttribute('value') || '').match(ONLY_HOLE);
      const v = m ? lookup(m[1], scopes) : node.getAttribute('value');
      const out = INERT.createDocumentFragment();
      if (v && v !== 'false') {
        const holder = INERT.createElement('div');
        Array.from(node.childNodes).forEach((c) => holder.appendChild(c));
        processChildren(holder, scopes);
        while (holder.firstChild) out.appendChild(holder.firstChild);
      }
      replaceWith(node, out);
      return;
    }

    if (tag === 'dc-import') {
      const props = {};
      Array.from(node.attributes).forEach((a) => {
        if (a.name === 'name' || a.name.indexOf('hint-') === 0) return;
        const m = a.value.match(ONLY_HOLE);
        props[camel(a.name)] = m ? lookup(m[1], scopes) : fill(a.value, scopes);
      });
      replaceWith(node, renderComponent(node.getAttribute('name'), props));
      return;
    }

    Array.from(node.attributes).forEach((a) => {
      const name = a.name;
      if (name.indexOf('hint-') === 0) { node.removeAttribute(name); return; }
      if (a.value.indexOf('{{') === -1) return;
      if (name.indexOf('on') === 0) {
        const m = a.value.match(ONLY_HOLE);
        const fn = m ? lookup(m[1], scopes) : null;
        node.removeAttribute(name);
        if (typeof fn === 'function') node.addEventListener(name.slice(2).toLowerCase(), (e) => fn(e));
        return;
      }
      node.setAttribute(name, fill(a.value, scopes));
    });
    if (tag === 'template') return;
    processChildren(node, scopes);
  }

  const DC = {
    instances: {},
    root: null,
    pageName: null,
    pending: false,
    children: new Set(),
    register(name, Cls, opts) {
      registry[name] = Cls;
      if (opts && opts.child) this.children.add(name);
    },
    isChild(name) { return this.children.has(name); },
    schedule() {
      if (this.pending) return;
      this.pending = true;
      requestAnimationFrame(() => { this.pending = false; this.render(); });
    },
    render() {
      const frag = renderComponent(this.pageName, {});
      this.root.replaceChildren(document.adoptNode(frag));
    },
    mount(pageName, rootId) {
      this.pageName = pageName;
      this.root = document.getElementById(rootId || 'app');
      this.render();
      if (location.hash) {
        const el = document.getElementById(decodeURIComponent(location.hash.slice(1)));
        if (el) el.scrollIntoView();
      }
    }
  };

  window.DCLogic = DCLogic;
  window.DC = DC;
})();
