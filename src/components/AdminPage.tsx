import { useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  ArrowLeft,
  Check,
  LoaderCircle,
  LogOut,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabase";

const IMAGE_BUCKET = "restaurant-images";
const AUTH_ALIAS_DOMAIN = "admin.invalid";
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

type ReviewRecord = {
  id: string;
  restaurante_id: string;
  autor: string;
  calificacion: number;
  precio_aproximado: number | string;
  volveria: boolean;
  platillo_favorito: string | null;
  comentario: string | null;
  imagen_path: string | null;
  created_at: string;
};

type RestaurantRecord = {
  id: string;
  nombre: string;
  tipo_comida: string;
  direccion: string;
  estado: "pendiente" | "visitado";
  fecha_visita: string | null;
  imagen_path: string | null;
  resenas: ReviewRecord[];
};

function getErrorMessage(error: unknown) {
  if (
    error &&
    typeof error === "object" &&
    "message" in error &&
    typeof error.message === "string"
  ) {
    return error.message;
  }
  return "Ocurrió un error inesperado.";
}

async function uploadAdminImage(file: File, folder = "") {
  if (!supabase) throw new Error("Supabase no está configurado.");
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    throw new Error("La imagen debe ser JPG, PNG, WebP o GIF.");
  }
  if (file.size > MAX_IMAGE_SIZE) {
    throw new Error("La imagen no puede superar los 5 MB.");
  }

  const extension =
    file.name
      .split(".")
      .pop()
      ?.toLowerCase()
      .replace(/[^a-z0-9]/g, "") || "img";
  const path = `${folder ? `${folder}/` : ""}${crypto.randomUUID()}.${extension}`;
  const { error } = await supabase.storage.from(IMAGE_BUCKET).upload(path, file, {
    cacheControl: "86400",
    contentType: file.type,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

async function removeAdminImage(path: string) {
  if (!supabase) throw new Error("Supabase no está configurado.");
  const { error } = await supabase.storage.from(IMAGE_BUCKET).remove([path]);
  if (error) throw error;
}

function AdminPage({ onNavigateHome }: { onNavigateHome: () => void }) {
  const [session, setSession] = useState<Session | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [adminLoading, setAdminLoading] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authError, setAuthError] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [records, setRecords] = useState<RestaurantRecord[]>([]);
  const [recordsLoading, setRecordsLoading] = useState(false);
  const [pageError, setPageError] = useState("");
  const [notice, setNotice] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [editingRestaurant, setEditingRestaurant] =
    useState<RestaurantRecord | null>(null);
  const [addingRestaurant, setAddingRestaurant] = useState(false);
  const [editingReview, setEditingReview] = useState<{
    restaurant: RestaurantRecord;
    review: ReviewRecord | null;
  } | null>(null);

  useEffect(() => {
    if (!supabase) {
      setSessionLoading(false);
      setAuthError(
        "Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env.",
      );
      return;
    }

    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) setAuthError(error.message);
      setSession(data.session);
      setSessionLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setIsAdmin(false);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    if (!session || !supabase) {
      setIsAdmin(false);
      setAdminLoading(false);
      return;
    }

    setAdminLoading(true);
    void supabase
      .from("admin_account")
      .select("user_id")
      .eq("user_id", session.user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setPageError(`No se pudo verificar el acceso. ${error.message}`);
          setIsAdmin(false);
        } else {
          setIsAdmin(Boolean(data));
          if (!data) {
            setPageError("Esta cuenta no tiene permisos de administrador.");
          } else {
            setPageError("");
          }
        }
        setAdminLoading(false);
      });

    return () => {
      active = false;
    };
  }, [session]);

  useEffect(() => {
    if (!isAdmin || !supabase) return;
    let active = true;
    setRecordsLoading(true);
    setPageError("");

    void supabase
      .from("restaurantes")
      .select(
        "id, nombre, tipo_comida, direccion, estado, fecha_visita, imagen_path, resenas(id, restaurante_id, autor, calificacion, precio_aproximado, volveria, platillo_favorito, comentario, imagen_path, created_at)",
      )
      .order("nombre", { ascending: true })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setPageError(`No se pudieron cargar los datos. ${error.message}`);
        } else {
          setRecords(
            (data ?? []).map((row) => ({
              ...row,
              resenas: row.resenas ?? [],
            })) as RestaurantRecord[],
          );
        }
        setRecordsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAdmin, reloadKey]);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setAuthError("");
    setPageError("");
    const normalizedUsername = username.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(normalizedUsername)) {
      setAuthError(
        "El usuario debe tener entre 3 y 32 caracteres: letras, números, punto, guion o guion bajo.",
      );
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: `${normalizedUsername}@${AUTH_ALIAS_DOMAIN}`,
      password,
    });
    if (error) setAuthError(`No se pudo iniciar sesión. ${error.message}`);
  }

  async function signOut() {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) {
      setPageError(`No se pudo cerrar sesión. ${error.message}`);
      return;
    }
    setRecords([]);
    setNotice("");
    setPageError("");
  }

  function showSuccess(message: string) {
    setNotice(message);
    setPageError("");
    setReloadKey((key) => key + 1);
    setAddingRestaurant(false);
    setEditingRestaurant(null);
    setEditingReview(null);
  }

  async function removeStoredImages(paths: Array<string | null>) {
    if (!supabase) throw new Error("Supabase no está configurado.");
    const uniquePaths = [...new Set(paths.filter((path): path is string => Boolean(path)))];
    if (!uniquePaths.length) return;
    const { error } = await supabase.storage
      .from(IMAGE_BUCKET)
      .remove(uniquePaths);
    if (error) throw error;
  }

  async function deleteRestaurant(restaurant: RestaurantRecord) {
    if (!supabase || !window.confirm(`¿Eliminar ${restaurant.nombre} y todas sus reseñas?`)) {
      return;
    }
    setPageError("");
    const imagePaths = [
      restaurant.imagen_path,
      ...restaurant.resenas.map((review) => review.imagen_path),
    ];
    const { data, error } = await supabase
      .from("restaurantes")
      .delete()
      .eq("id", restaurant.id)
      .select("id")
      .maybeSingle();
    if (error || !data) {
      setPageError(
        `No se pudo eliminar el restaurante. ${
          error?.message ?? "No se encontró el restaurante."
        }`,
      );
      return;
    }
    try {
      await removeStoredImages(imagePaths);
      showSuccess("Restaurante eliminado.");
    } catch (error) {
      showSuccess(
        `Restaurante eliminado. No se pudieron eliminar todas las imágenes: ${getErrorMessage(
          error,
        )}`,
      );
    }
  }

  async function deleteReview(restaurant: RestaurantRecord, review: ReviewRecord) {
    if (!supabase || !window.confirm(`¿Eliminar la reseña de ${review.autor}?`)) {
      return;
    }
    setPageError("");
    const { data, error } = await supabase
      .from("resenas")
      .delete()
      .eq("id", review.id)
      .select("id")
      .maybeSingle();
    if (error || !data) {
      setPageError(
        `No se pudo eliminar la reseña. ${
          error?.message ?? "No se encontró la reseña."
        }`,
      );
      return;
    }
    try {
      await removeStoredImages([review.imagen_path]);
      showSuccess(`Reseña de ${restaurant.nombre} eliminada.`);
    } catch (error) {
      showSuccess(
        `Reseña eliminada. No se pudo eliminar su imagen: ${getErrorMessage(
          error,
        )}`,
      );
    }
  }

  if (sessionLoading || adminLoading) {
    return (
      <main className="admin-page">
        <div className="admin-loading" role="status">
          <LoaderCircle className="animate-spin" size={22} />
          <span>Verificando acceso...</span>
        </div>
      </main>
    );
  }

  if (session && !isAdmin) {
    return (
      <main className="admin-page">
        <section className="admin-auth-card">
          <h1>Acceso denegado</h1>
          <p>Esta cuenta no tiene permisos de administrador.</p>
          <button className="admin-secondary-button" onClick={signOut}>
            <LogOut size={16} /> Cerrar sesión
          </button>
        </section>
      </main>
    );
  }

  if (!session) {
    return (
      <main className="admin-page">
        <section className="admin-auth-card">
          <a
            className="admin-back-link"
            href="/"
            onClick={(event) => {
              event.preventDefault();
              onNavigateHome();
            }}
          >
            <ArrowLeft size={16} /> Restaurantes
          </a>
          <h1>Administración</h1>
          <form className="admin-form" onSubmit={signIn}>
            <label>
              Usuario
              <input
                type="text"
                required
                minLength={3}
                maxLength={32}
                pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,31}"
                autoComplete="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <label>
              Contraseña
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            {(authError || pageError) && (
              <p className="admin-error" role="alert">
                {authError || pageError}
              </p>
            )}
            <button className="admin-primary-button" type="submit">
              Iniciar sesión
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="admin-page">
      <header className="admin-header">
        <div>
          <a
            className="admin-back-link"
            href="/"
            onClick={(event) => {
              event.preventDefault();
              onNavigateHome();
            }}
          >
            <ArrowLeft size={16} /> Restaurantes
          </a>
          <h1>Administración</h1>
        </div>
        <button className="admin-secondary-button" onClick={signOut}>
          <LogOut size={16} /> Cerrar sesión
        </button>
      </header>

      <div className="admin-toolbar">
        <h2>Restaurantes y reseñas</h2>
        <button
          className="admin-primary-button"
          onClick={() => setAddingRestaurant(true)}
        >
          <Plus size={16} /> Agregar restaurante
        </button>
      </div>

      {pageError && (
        <p className="admin-error" role="alert">
          {pageError}
          <button
            type="button"
            className="admin-secondary-button"
            onClick={() => setReloadKey((key) => key + 1)}
          >
            Reintentar
          </button>
        </p>
      )}
      {notice && <p className="admin-notice" role="status">{notice}</p>}
      {recordsLoading ? (
        <div className="admin-loading" role="status">
          <LoaderCircle className="animate-spin" size={22} />
          <span>Cargando datos...</span>
        </div>
      ) : (
        <div className="admin-record-list">
          {records.map((restaurant) => (
            <article className="admin-record" key={restaurant.id}>
              <div className="admin-record-heading">
                <div>
                  <h3>{restaurant.nombre}</h3>
                  <p>
                    {restaurant.tipo_comida} · {restaurant.estado}
                    {restaurant.direccion ? ` · ${restaurant.direccion}` : ""}
                  </p>
                </div>
                <div className="admin-record-actions">
                  <button
                    className="admin-icon-button"
                    aria-label={`Agregar reseña a ${restaurant.nombre}`}
                    onClick={() =>
                      setEditingReview({ restaurant, review: null })
                    }
                  >
                    <Plus size={14} />
                  </button>
                  <button
                    className="admin-icon-button"
                    aria-label={`Editar ${restaurant.nombre}`}
                    onClick={() => setEditingRestaurant(restaurant)}
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    className="admin-icon-button danger"
                    aria-label={`Eliminar ${restaurant.nombre}`}
                    onClick={() => void deleteRestaurant(restaurant)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
              {restaurant.resenas.map((review) => (
                <div className="admin-review-row" key={review.id}>
                  <span>
                    {review.autor} · {review.calificacion}/5 · $
                    {review.precio_aproximado}
                  </span>
                  <div className="admin-record-actions">
                    <button
                      className="admin-icon-button"
                      aria-label={`Editar reseña de ${review.autor}`}
                      onClick={() =>
                        setEditingReview({ restaurant, review })
                      }
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      className="admin-icon-button danger"
                      aria-label={`Eliminar reseña de ${review.autor}`}
                      onClick={() => void deleteReview(restaurant, review)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
              {!restaurant.resenas.length && (
                <p className="admin-empty-reviews">Sin reseñas</p>
              )}
            </article>
          ))}
          {!records.length && <p className="admin-empty-reviews">Sin restaurantes</p>}
        </div>
      )}

      {(addingRestaurant || editingRestaurant) && (
        <RestaurantEditor
          restaurant={editingRestaurant}
          onClose={() => {
            setAddingRestaurant(false);
            setEditingRestaurant(null);
          }}
          onSaved={(message) =>
            showSuccess(
              message ??
                (editingRestaurant
                  ? "Restaurante actualizado."
                  : "Restaurante creado."),
            )
          }
        />
      )}
      {editingReview && (
        <ReviewEditor
          restaurant={editingReview.restaurant}
          review={editingReview.review}
          onClose={() => setEditingReview(null)}
          onSaved={(message) => showSuccess(message ?? "Reseña guardada.")}
        />
      )}
    </main>
  );
}

type EditorProps = {
  title: string;
  onClose: () => void;
  onSaved: (message?: string) => void;
  children: (saving: boolean, error: string) => ReactNode;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<string | void>;
};

function Editor({ title, onClose, onSaved, children, onSubmit }: EditorProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const message = await onSubmit(event);
      onSaved(message || undefined);
    } catch (cause) {
      setError(getErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="admin-modal-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <section className="admin-modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="admin-modal-heading">
          <h2>{title}</h2>
          <button className="admin-icon-button" type="button" aria-label="Cerrar" onClick={onClose} disabled={saving}>
            <X size={18} />
          </button>
        </header>
        <form className="admin-form" onSubmit={submit}>
          {children(saving, error)}
          <div className="admin-modal-actions">
            <button className="admin-secondary-button" type="button" onClick={onClose} disabled={saving}>Cancelar</button>
            <button className="admin-primary-button" type="submit" disabled={saving}>
              {saving ? <LoaderCircle className="animate-spin" size={16} /> : <Check size={16} />}
              Guardar
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

type RestaurantEditorProps = {
  restaurant: RestaurantRecord | null;
  onClose: () => void;
  onSaved: (message?: string) => void;
};

function RestaurantEditor({ restaurant, onClose, onSaved }: RestaurantEditorProps) {
  const [name, setName] = useState(restaurant?.nombre ?? "");
  const [cuisine, setCuisine] = useState(restaurant?.tipo_comida ?? "");
  const [address, setAddress] = useState(restaurant?.direccion ?? "");
  const [status, setStatus] = useState<"pendiente" | "visitado">(restaurant?.estado ?? "pendiente");
  const [visitDate, setVisitDate] = useState(restaurant?.fecha_visita ?? "");
  const [imageFile, setImageFile] = useState<File | null>(null);

  return (
    <Editor
      title={restaurant ? "Editar restaurante" : "Agregar restaurante"}
      onClose={onClose}
      onSaved={onSaved}
      onSubmit={async () => {
        if (!supabase) throw new Error("Supabase no está configurado.");
        const uploadedPath = imageFile
          ? await uploadAdminImage(imageFile)
          : null;
        const values = {
          nombre: name.trim(),
          tipo_comida: cuisine.trim(),
          direccion: address.trim(),
          estado: status,
          fecha_visita: status === "visitado" ? visitDate || null : null,
          imagen_path: uploadedPath ?? restaurant?.imagen_path ?? null,
        };
        const result = restaurant
          ? await supabase.from("restaurantes").update(values).eq("id", restaurant.id)
          : await supabase.from("restaurantes").insert(values);
        if (result.error) {
          if (uploadedPath) {
            try {
              await removeAdminImage(uploadedPath);
            } catch (cleanupError) {
              throw new Error(
                `${result.error.message} No se pudo limpiar la imagen subida: ${getErrorMessage(cleanupError)}`,
              );
            }
          }
          throw result.error;
        }
        if (uploadedPath && restaurant?.imagen_path) {
          try {
            await removeAdminImage(restaurant.imagen_path);
          } catch (cleanupError) {
            return `Restaurante guardado, pero no se pudo eliminar la imagen anterior: ${getErrorMessage(cleanupError)}`;
          }
        }
      }}
    >
      {(_saving, error) => (
        <>
          <label>Nombre<input required maxLength={120} value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Tipo de comida<input required maxLength={80} value={cuisine} onChange={(event) => setCuisine(event.target.value)} /></label>
          <label>Dirección<input required maxLength={250} value={address} onChange={(event) => setAddress(event.target.value)} /></label>
          <label>Estado<select value={status} onChange={(event) => setStatus(event.target.value as "pendiente" | "visitado")}><option value="pendiente">Pendiente</option><option value="visitado">Visitado</option></select></label>
          {status === "visitado" && <label>Fecha de visita<input type="date" value={visitDate} onChange={(event) => setVisitDate(event.target.value)} /></label>}
          <label>
            Subir imagen (opcional)
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
            />
            <small>
              {imageFile
                ? `Se usará: ${imageFile.name}`
                : restaurant?.imagen_path
                  ? "Ya tiene imagen; selecciona otra para reemplazarla."
                  : "Selecciona una imagen para agregarla."}
            </small>
          </label>
          {error && <p className="admin-error" role="alert">{error}</p>}
        </>
      )}
    </Editor>
  );
}

type ReviewEditorProps = {
  restaurant: RestaurantRecord;
  review: ReviewRecord | null;
  onClose: () => void;
  onSaved: (message?: string) => void;
};

function ReviewEditor({ restaurant, review, onClose, onSaved }: ReviewEditorProps) {
  const [author, setAuthor] = useState(review?.autor ?? "");
  const [rating, setRating] = useState(String(review?.calificacion ?? 5));
  const [price, setPrice] = useState(String(review?.precio_aproximado ?? "0"));
  const [wouldReturn, setWouldReturn] = useState(String(review?.volveria ?? true));
  const [dish, setDish] = useState(review?.platillo_favorito ?? "");
  const [comment, setComment] = useState(review?.comentario ?? "");
  const [imageFile, setImageFile] = useState<File | null>(null);

  return (
    <Editor
      title={`${review ? "Editar" : "Agregar"} reseña · ${restaurant.nombre}`}
      onClose={onClose}
      onSaved={onSaved}
      onSubmit={async () => {
        if (!supabase) throw new Error("Supabase no está configurado.");
        const uploadedPath = imageFile
          ? await uploadAdminImage(imageFile, restaurant.id)
          : null;
        const values = {
          restaurante_id: restaurant.id,
          autor: author.trim(),
          calificacion: Number(rating),
          precio_aproximado: Number(price),
          volveria: wouldReturn === "true",
          platillo_favorito: dish.trim() || null,
          comentario: comment.trim() || null,
          imagen_path: uploadedPath ?? review?.imagen_path ?? null,
        };
        const result = review
          ? await supabase
              .from("resenas")
              .update(values)
              .eq("id", review.id)
          : await supabase.from("resenas").insert(values);
        if (result.error) {
          if (uploadedPath) {
            try {
              await removeAdminImage(uploadedPath);
            } catch (cleanupError) {
              throw new Error(
                `${result.error.message} No se pudo limpiar la imagen subida: ${getErrorMessage(cleanupError)}`,
              );
            }
          }
          throw result.error;
        }
        if (uploadedPath && review?.imagen_path) {
          try {
            await removeAdminImage(review.imagen_path);
          } catch (cleanupError) {
            return `Reseña guardada, pero no se pudo eliminar la imagen anterior: ${getErrorMessage(cleanupError)}`;
          }
        }
      }}
    >
      {(_saving, error) => (
        <>
          <label>Autor<input required maxLength={100} value={author} onChange={(event) => setAuthor(event.target.value)} /></label>
          <label>Calificación<select value={rating} onChange={(event) => setRating(event.target.value)}>{[1, 2, 3, 4, 5].map((value) => <option key={value} value={value}>{value}</option>)}</select></label>
          <label>Precio aproximado<input required type="number" min="0" step="1" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
          <label>¿Volvería?<select value={wouldReturn} onChange={(event) => setWouldReturn(event.target.value)}><option value="true">Sí</option><option value="false">No</option></select></label>
          <label>Comida<input maxLength={120} value={dish} onChange={(event) => setDish(event.target.value)} /></label>
          <label>Comentario<textarea maxLength={1000} rows={3} value={comment} onChange={(event) => setComment(event.target.value)} /></label>
          <label>
            Subir imagen (opcional)
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
            />
            <small>
              {imageFile
                ? `Se usará: ${imageFile.name}`
                : review?.imagen_path
                  ? "Ya tiene imagen; selecciona otra para reemplazarla."
                  : "Selecciona una imagen para agregarla."}
            </small>
          </label>
          {error && <p className="admin-error" role="alert">{error}</p>}
        </>
      )}
    </Editor>
  );
}

export default AdminPage;
