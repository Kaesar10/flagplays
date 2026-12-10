// Apertura de la sección «Catálogo» y acciones sobre una jugada del catálogo.
import { h, toast } from './ui.js';

let overlay = null;
let editor = null;
let mod = null;

async function loadMod() {
  if (mod) return mod;
  mod = await import('./catalog-ui.js').catch((e) => (console.warn('[catálogo] catalog-ui', e), null));
  return mod;
}

/** ¿Está abierto el catálogo? */
export function isCatalogOpen() {
  return !!overlay;
}

/**
 * Abre el catálogo a pantalla completa.
 * @param {{store:any, onEdit?:Function, onWristband?:Function, onClose?:Function}} opts
 */
export async function openCatalogEditor({ store, onEdit, onWristband, onClose, onAdded } = {}) {
  if (overlay) return;
  const mods = await loadMod();
  if (!mods || typeof mods.createCatalogEditor !== 'function') {
    toast('El catálogo todavía no está disponible', 'error', 3200);
    return;
  }

  overlay = h('div', {
    class: 'section-overlay',
    role: 'dialog',
    'aria-modal': 'true',
    'aria-label': 'Catálogo de jugadas',
  });
  document.body.append(overlay);

  const close = () => {
    document.removeEventListener('keydown', atajos, true);
    try {
      editor?.destroy?.();
    } catch (err) {
      console.warn('[catálogo] destroy', err);
    }
    editor = null;
    overlay?.remove();
    overlay = null;
    onClose?.();
  };

  /** Mete una copia de la jugada en la libreta y devuelve la jugada creada. */
  const addToBook = (item) => {
    const base = item.play || {};
    const created = store.actions.addPlay('offense', {
      name: item.name,
      formation: base.formation,
      category: base.category,
      tags: [...(base.tags || []), 'catálogo'],
      notes: base.notes,
      field: base.field,
      players: (base.players || []).map((p) => ({ ...p, path: p.path ? p.path.map((pt) => ({ ...pt })) : null })),
      ball: base.ball ? { ...base.ball } : { targetId: null, releaseAt: 2 },
    });
    return created;
  };

  const atajos = (evt) => {
    if (!editor) return;
    const activo = evt.target;
    const escribiendo = activo && /^(input|textarea|select)$/i.test(activo.tagName || '');
    if (escribiendo) return;
    if ((evt.ctrlKey || evt.metaKey) && String(evt.key).toLowerCase() === 'a') {
      evt.preventDefault();
      editor.marcarTodas?.();
    } else if (evt.key === 'Escape') {
      editor.limpiarMarcas?.();
    }
  };
  document.addEventListener('keydown', atajos, true);

  editor = mods.createCatalogEditor({
    root: overlay,
    store,
    onClose: close,
    onAdd: (item) => {
      // Una jugada mía que está fuera de la libreta vuelve a ella.
      if (item.origen === 'Mía' && item.play) {
        store.actions.setInLibrary(item.play.id, true);
        toast(`«${item.name}» vuelve a tu libreta`, 'ok', 2000);
        onAdded?.(item.play);
        editor?.refrescar?.();
        return;
      }
      const created = addToBook(item);
      toast(`«${item.name}» añadida a tu libreta`, 'ok', 2000);
      if (created) onAdded?.(created);
      editor?.refrescar?.();
    },
    onEdit: (item) => {
      const created = addToBook(item);
      close();
      if (created) {
        store.selectPlay?.(created.id);
        toast(`«${item.name}» añadida y abierta para editar`, 'ok', 2400);
        onEdit?.(created);
      }
    },
    onOpen: (play) => {
      if (!play) return;
      close();
      store.selectPlay?.(play.id);
      onEdit?.(play);
    },
    onAddMany: (lista) => {
      // No dupliques: si ya tienes una jugada con ese nombre, se salta.
      const norm = (s) => String(s || '').trim().toLowerCase();
      const existentes = new Set(store.getPlaybook().plays.map((p) => norm(p.name)));
      const creadas = [];
      let repetidas = 0;
      for (const item of lista) {
        if (item.origen === 'Mía' && item.play) {
          if (item.play.inLibrary === false) {
            store.actions.setInLibrary(item.play.id, true);
            creadas.push(item.play);
          } else {
            repetidas += 1;
          }
          continue;
        }
        if (existentes.has(norm(item.name))) {
          repetidas += 1;
          continue;
        }
        const creada = addToBook(item);
        if (creada) {
          creadas.push(creada);
          existentes.add(norm(creada.name));
        }
      }
      if (creadas.length) onAdded?.(creadas[creadas.length - 1]);
      editor?.refrescar?.();
      return { creadas: creadas.length, repetidas };
    },
    onFolderMany: (lista, anchor) => {
      // Reutiliza la jugada si ya existe en la libreta; si no, la crea.
      const norm = (s) => String(s || '').trim().toLowerCase();
      const porNombre = new Map(store.getPlaybook().plays.map((p) => [norm(p.name), p.id]));
      const ids = [];
      for (const item of lista) {
        const ya = porNombre.get(norm(item.name));
        if (ya) {
          ids.push(ya);
          continue;
        }
        const creada = addToBook(item);
        if (creada) {
          ids.push(creada.id);
          porNombre.set(norm(creada.name), creada.id);
        }
      }
      if (!ids.length) return;
      import('./folder-picker.js').then(({ openFolderMenu }) =>
        openFolderMenu({ store, playIds: ids, anchor })
      );
    },
    onFolder: (item, anchor) => {
      if (item.origen === 'Mía' && item.play) {
        onAdded?.(item.play);
        import('./folder-picker.js').then(({ openFolderMenu }) =>
          openFolderMenu({ store, playIds: [item.play.id], anchor })
        );
        return;
      }
      const created = addToBook(item);
      if (!created) return;
      toast(`«${item.name}» añadida a tu libreta`, 'ok', 1800);
      onAdded?.(created);
      import('./folder-picker.js').then(({ openFolderMenu }) =>
        openFolderMenu({ store, playIds: [created.id], anchor })
      );
    },
    onWristband: (item) => {
      const created = addToBook(item);
      close();
      if (created) {
        toast(`«${item.name}» añadida: ya está en la lista de impresión`, 'ok', 2600);
        onWristband?.(created);
      }
    },
  });
  if (editor && typeof editor.render === 'function') editor.render();

  if (typeof window !== 'undefined') window.__catalogEditor = { close, get editor() { return editor; } };
}

/** Cierra el catálogo si está abierto. */
export function closeCatalogEditor() {
  if (!overlay) return false;
  const api = typeof window !== 'undefined' ? window.__catalogEditor : null;
  if (api && typeof api.close === 'function') api.close();
  else {
    overlay.remove();
    overlay = null;
  }
  return true;
}
