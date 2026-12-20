import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ImagePlus,
  LoaderCircle,
  MapPin,
  Moon,
  Plus,
  Search,
  Star,
  Sun,
  Utensils,
  UserRound,
  X,
} from "lucide-react";
import { supabase } from "./lib/supabase";
import RestaurantDetail, {
  type RestaurantReview,
} from "./components/RestaurantDetail";
import AdminPage from "./components/AdminPage";

type RestaurantStatus = "pendiente" | "visitado";
type StatusFilter = "todos" | RestaurantStatus;
const IMAGE_BUCKET = "restaurant-images";
const THEME_STORAGE_KEY = "restaurant-app-theme";
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
type Theme = "light" | "dark";

function getInitialTheme(): Theme {
  try {
    return localStorage.getItem(THEME_STORAGE_KEY) === "dark" ? "dark" : "light";
  } catch (error) {
    console.error("No se pudo leer el tema guardado.", error);
    return "light";
  }
}

type RestaurantRow = {
  id: string;
  nombre: string;
  tipo_comida: string | null;
  direccion: string | null;
  estado: string;
  fecha_visita: string | null;
  imagen_path: string | null;
  resenas: { calificacion: number | null }[] | null;
};

type Restaurant = {
  id: string;
  name: string;
  cuisine: string;
  address: string | null;
  imageUrl: string | null;
  status: string;
  visitDate: string | null;
  averageRating: number | null;
  reviewCount: number;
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

function RestaurantApp({
  onNavigateAdmin,
}: {
  onNavigateAdmin: () => void;
}) {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
  const [cuisineFilter, setCuisineFilter] = useState("todos");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [isCreateFormOpen, setIsCreateFormOpen] = useState(false);
  const [openedRestaurantId, setOpenedRestaurantId] = useState<string | null>(
    null,
  );
  const [expandedRestaurantImage, setExpandedRestaurantImage] = useState<{
    url: string;
    alt: string;
  } | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch (error) {
      console.error("No se pudo guardar el tema seleccionado.", error);
    }
  }, [theme]);

  useEffect(() => {
    if (!expandedRestaurantImage) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setExpandedRestaurantImage(null);
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [expandedRestaurantImage]);

  useEffect(() => {
    let active = true;

    async function loadRestaurants() {
      if (!supabase) {
        setLoadError(
          "Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en tu archivo .env.",
        );
        setLoading(false);
        return;
      }

      setLoading(true);
      setLoadError("");

      try {
        const { data, error } = await supabase
          .from("restaurantes")
          .select(
            "id, nombre, tipo_comida, direccion, estado, fecha_visita, imagen_path, resenas(calificacion)",
          )
          .order("nombre", { ascending: true });

        if (error) throw error;

        const rows = (data ?? []) as RestaurantRow[];
        const imagePaths = rows
          .map((row) => row.imagen_path)
          .filter((path): path is string => Boolean(path));
        const imageUrls = new Map<string, string>();
        if (imagePaths.length) {
          const { data: signedImages, error: imageError } = await supabase.storage
            .from(IMAGE_BUCKET)
            .createSignedUrls(imagePaths, 60 * 60 * 24);
          if (imageError) throw imageError;
          for (const image of signedImages ?? []) {
            if (image.path && image.signedUrl) {
              imageUrls.set(image.path, image.signedUrl);
            }
          }
        }

        const mappedRestaurants = rows.map((row) => {
          const ratings = (row.resenas ?? [])
            .map((review) => review.calificacion)
            .filter(
              (rating): rating is number =>
                typeof rating === "number" && Number.isFinite(rating),
            );
          const averageRating = ratings.length
            ? ratings.reduce((total, rating) => total + rating, 0) /
              ratings.length
            : null;

          return {
            id: row.id,
            name: row.nombre,
            cuisine: row.tipo_comida?.trim() || "Sin especificar",
            address: row.direccion?.trim() || null,
            imageUrl: row.imagen_path
              ? imageUrls.get(row.imagen_path) ?? null
              : null,
            status: row.estado?.toLowerCase() || "sin estado",
            visitDate: row.fecha_visita,
            averageRating,
            reviewCount: ratings.length,
          };
        });

        if (active) setRestaurants(mappedRestaurants);
      } catch (error) {
        console.error("No se pudieron cargar los restaurantes.", error);
        if (active) {
          setLoadError(
            `No se pudieron cargar los restaurantes. ${getErrorMessage(error)}`,
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadRestaurants();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const cuisines = useMemo(
    () =>
      [...new Set(restaurants.map((restaurant) => restaurant.cuisine))].sort(
        (a, b) => a.localeCompare(b, "es"),
      ),
    [restaurants],
  );

  const filteredRestaurants = useMemo(
    () =>
      restaurants.filter((restaurant) => {
        const matchesStatus =
          statusFilter === "todos" || restaurant.status === statusFilter;
        const matchesCuisine =
          cuisineFilter === "todos" || restaurant.cuisine === cuisineFilter;
        const matchesSearch =
          `${restaurant.name} ${restaurant.address ?? ""} ${restaurant.cuisine}`
            .toLocaleLowerCase("es")
            .includes(search.trim().toLocaleLowerCase("es"));
        return matchesStatus && matchesCuisine && matchesSearch;
      }),
    [restaurants, statusFilter, cuisineFilter, search],
  );

  function clearFilters() {
    setStatusFilter("todos");
    setCuisineFilter("todos");
    setSearch("");
  }

  function handleRestaurantCreated() {
    setIsCreateFormOpen(false);
    clearFilters();
    setReloadKey((key) => key + 1);
  }

  function handleReviewAdded(
    restaurantId: string,
    review: RestaurantReview,
    visitDate?: string,
  ) {
    setRestaurants((current) =>
      current.map((restaurant) => {
        if (restaurant.id !== restaurantId) return restaurant;
        const reviewCount = restaurant.reviewCount + 1;
        const averageRating =
          ((restaurant.averageRating ?? 0) * restaurant.reviewCount +
            review.rating) /
          reviewCount;
        return {
          ...restaurant,
          averageRating,
          reviewCount,
          status: visitDate ? "visitado" : restaurant.status,
          visitDate: visitDate ?? restaurant.visitDate,
        };
      }),
    );
  }

  const openedRestaurant = restaurants.find(
    (restaurant) => restaurant.id === openedRestaurantId,
  );

  return (
    <main className="app min-h-screen bg-stone-50 text-stone-900">
      <div className="page-shell mx-auto w-full max-w-6xl px-4 sm:px-6">
        <section className="page-heading flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <h1 id="list-title">
            Restaurantes{" "}
            <span className="result-count">{filteredRestaurants.length}</span>
          </h1>
          <div className="flex items-center gap-2">
            <a
              className="admin-entry-button inline-flex h-11 w-11 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-700 transition hover:bg-stone-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              href="/admin"
              aria-label="Administrar"
              title="Administrar"
              onClick={(event) => {
                event.preventDefault();
                onNavigateAdmin();
              }}
            >
              <UserRound size={17} aria-hidden="true" />
            </a>
            <button
              type="button"
              className="theme-toggle inline-flex h-11 w-11 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-700 transition hover:bg-stone-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              aria-label={
                theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"
              }
              title={theme === "dark" ? "Modo claro" : "Modo oscuro"}
              aria-pressed={theme === "dark"}
              onClick={() =>
                setTheme((current) => (current === "dark" ? "light" : "dark"))
              }
            >
              {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button
              className="create-button inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-900 px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-950 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              onClick={() => setIsCreateFormOpen(true)}
            >
              <Plus size={17} />
              Agregar restaurante
            </button>
          </div>
        </section>

        <section
          className="restaurant-section"
          aria-label="Lista de restaurantes"
        >
          <div className="filters" aria-label="Filtros de restaurantes">
            <div className="status-filters" aria-label="Filtrar por estado">
              {(
                [
                  ["todos", "Todos"],
                  ["pendiente", "Pendientes"],
                  ["visitado", "Visitados"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  className={`status-filter ${
                    statusFilter === value ? "selected" : ""
                  }`}
                  aria-pressed={statusFilter === value}
                  onClick={() => setStatusFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="filter-controls">
              <label className="select-control">
                <Utensils size={16} aria-hidden="true" />
                <span className="visually-hidden">Tipo de comida</span>
                <select
                  value={cuisineFilter}
                  onChange={(event) => setCuisineFilter(event.target.value)}
                  aria-label="Filtrar por tipo de comida"
                >
                  <option value="todos">Todos los tipos</option>
                  {cuisines.map((cuisine) => (
                    <option key={cuisine} value={cuisine}>
                      {cuisine}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} aria-hidden="true" />
              </label>
              <label className="search-control">
                <Search size={16} aria-hidden="true" />
                <span className="visually-hidden">Buscar restaurantes</span>
                <input
                  type="search"
                  placeholder="Buscar restaurante o dirección"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </label>
            </div>
          </div>

          {loadError ? (
            <div
              className="my-4 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-950 sm:p-5"
              role="alert"
            >
              <AlertCircle className="mt-0.5 shrink-0 text-rose-700" size={20} />
              <div>
                <h3 className="text-sm font-semibold">
                  Error al cargar restaurantes
                </h3>
                <p className="mt-1 text-xs leading-5 text-rose-900/80">
                  {loadError}
                </p>
                <button
                  className="mt-4 inline-flex min-h-10 items-center rounded-lg border border-rose-300 bg-white px-4 text-xs font-semibold text-rose-900 transition hover:bg-rose-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
                  onClick={() => setReloadKey((key) => key + 1)}
                >
                  Reintentar
                </button>
              </div>
            </div>
          ) : loading ? (
            <div
              className="grid grid-cols-1 gap-3 py-2 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
              role="status"
              aria-live="polite"
              aria-label="Cargando restaurantes"
            >
              <span className="sr-only">Cargando restaurantes...</span>
              {[0, 1, 2].map((item) => (
                <div
                  className="animate-pulse rounded-xl border border-stone-200 bg-white p-5 motion-reduce:animate-none"
                  key={item}
                >
                  <div className="flex items-center justify-between">
                    <div className="h-10 w-10 rounded-xl bg-stone-200" />
                    <div className="h-6 w-20 rounded-full bg-stone-200" />
                  </div>
                  <div className="mt-5 h-5 w-3/4 rounded bg-stone-200" />
                  <div className="mt-2 h-3 w-1/2 rounded bg-stone-100" />
                  <div className="mt-6 border-t border-stone-100 pt-4">
                    <div className="h-3 w-2/3 rounded bg-stone-100" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredRestaurants.length ? (
            <div className="restaurant-grid">
              {filteredRestaurants.map((restaurant) => {
                const statusLabel =
                  restaurant.status === "visitado"
                    ? "Visitado"
                    : restaurant.status === "pendiente"
                      ? "Pendiente"
                      : restaurant.status;
                const statusClass =
                  restaurant.status === "visitado"
                    ? "visited"
                    : restaurant.status === "pendiente"
                      ? "pending"
                      : "unknown";

                return (
                  <article className="restaurant-card" key={restaurant.id}>
                    {restaurant.imageUrl ? (
                      <button
                        type="button"
                        className="restaurant-image-button"
                        aria-label={`Ampliar imagen de ${restaurant.name}`}
                        onClick={() => {
                          const imageUrl = restaurant.imageUrl;
                          if (!imageUrl) return;
                          setExpandedRestaurantImage({
                            url: imageUrl,
                            alt: restaurant.name,
                          });
                        }}
                      >
                        <img
                          className="restaurant-image"
                          src={restaurant.imageUrl}
                          alt=""
                          loading="lazy"
                        />
                      </button>
                    ) : (
                      <div className="restaurant-image-placeholder" aria-hidden="true">
                        <Utensils size={25} />
                      </div>
                    )}
                    <button
                      type="button"
                      className="card-open-button"
                      aria-label={`Abrir reseñas de ${restaurant.name}`}
                      onClick={() => setOpenedRestaurantId(restaurant.id)}
                    >
                    <div className="card-topline">
                      <span className={`status-badge ${statusClass}`}>
                        {restaurant.status === "visitado" && (
                          <Check size={13} aria-hidden="true" />
                        )}
                        {statusLabel}
                      </span>
                    </div>
                    <h3>{restaurant.name}</h3>
                    <p className="restaurant-cuisine">{restaurant.cuisine}</p>
                    <div className="card-bottomline">
                      {restaurant.address && (
                        <span className="restaurant-address-line">
                          <MapPin size={15} aria-hidden="true" />
                          {restaurant.address}
                        </span>
                      )}
                      <span
                        className="restaurant-rating"
                        aria-label={
                          restaurant.averageRating === null
                            ? "Sin reseñas"
                            : `Promedio ${restaurant.averageRating.toLocaleString(
                                "es",
                                {
                                  minimumFractionDigits: 1,
                                  maximumFractionDigits: 1,
                                },
                              )} de 5, ${restaurant.reviewCount} reseñas`
                        }
                      >
                        <Star
                          size={15}
                          fill={
                            restaurant.averageRating === null
                              ? "none"
                              : "currentColor"
                          }
                        />
                        {restaurant.averageRating === null ? (
                          <span className="no-rating">Sin reseñas</span>
                        ) : (
                          <span>
                            {restaurant.averageRating.toLocaleString("es", {
                              minimumFractionDigits: 1,
                              maximumFractionDigits: 1,
                            })}
                          </span>
                        )}
                      </span>
                    </div>
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="my-6 flex flex-col items-center rounded-2xl border border-dashed border-stone-300 bg-white/70 px-5 py-12 text-center">
              <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-800">
                <Utensils size={21} />
              </span>
              <h3 className="font-serif text-lg font-medium text-stone-900">
                {restaurants.length
                  ? "Sin resultados"
                  : "Sin restaurantes"}
              </h3>
              {restaurants.length > 0 && (
                <button
                  className="mt-4 min-h-10 rounded-lg border border-stone-300 bg-white px-4 text-xs font-semibold text-stone-700 transition hover:bg-stone-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                  onClick={clearFilters}
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          )}
        </section>
      </div>
      {isCreateFormOpen && (
        <RestaurantCreateForm
          onClose={() => setIsCreateFormOpen(false)}
          onCreated={handleRestaurantCreated}
        />
      )}
      {openedRestaurant && (
        <RestaurantDetail
          restaurant={{
            id: openedRestaurant.id,
            name: openedRestaurant.name,
            address: openedRestaurant.address,
            imageUrl: openedRestaurant.imageUrl,
            status: openedRestaurant.status,
            visitDate: openedRestaurant.visitDate,
          }}
          onClose={() => setOpenedRestaurantId(null)}
          onReviewAdded={(review, visitDate) =>
            handleReviewAdded(openedRestaurant.id, review, visitDate)
          }
        />
      )}
      {expandedRestaurantImage && (
        <div
          className="review-image-lightbox"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setExpandedRestaurantImage(null);
            }
          }}
        >
          <section
            className="relative flex max-h-full max-w-full items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label={`Imagen de ${expandedRestaurantImage.alt}`}
          >
            <button
              type="button"
              className="absolute right-2 top-2 z-10 grid h-10 w-10 place-items-center rounded-full bg-black/70 text-white hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:right-3 sm:top-3"
              aria-label="Cerrar imagen ampliada"
              onClick={() => setExpandedRestaurantImage(null)}
            >
              <X size={20} />
            </button>
            <img
              className="max-h-[90dvh] max-w-[94vw] rounded-lg object-contain shadow-2xl"
              src={expandedRestaurantImage.url}
              alt={expandedRestaurantImage.alt}
            />
          </section>
        </div>
      )}
    </main>
  );
}

type RestaurantCreateFormProps = {
  onClose: () => void;
  onCreated: () => void;
};

function RestaurantCreateForm({
  onClose,
  onCreated,
}: RestaurantCreateFormProps) {
  const [name, setName] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [address, setAddress] = useState("");
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(null);
      return;
    }

    const previewUrl = URL.createObjectURL(imageFile);
    setImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [imageFile]);

  async function submitRestaurant(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setFormError(
        "Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en tu archivo .env.",
      );
      return;
    }

    setSaving(true);
    setFormError("");
    let uploadedImagePath: string | null = null;
    try {
      let imagePath: string | null = null;
      if (imageFile) {
        const extension =
          imageFile.name
            .split(".")
            .pop()
            ?.toLowerCase()
            .replace(/[^a-z0-9]/g, "") || "img";
        const path = `${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from(IMAGE_BUCKET)
          .upload(path, imageFile, {
            cacheControl: "86400",
            contentType: imageFile.type,
            upsert: false,
          });
        if (uploadError) throw uploadError;
        uploadedImagePath = path;
        imagePath = path;
      }

      const { error } = await supabase.from("restaurantes").insert({
        nombre: name.trim(),
        tipo_comida: cuisine.trim(),
        direccion: address.trim(),
        estado: "pendiente",
        imagen_path: imagePath,
      });

      if (error) throw error;
      onCreated();
    } catch (error) {
      console.error("No se pudo crear el restaurante.", error);
      let message =
        /bucket not found/i.test(getErrorMessage(error))
          ? 'No existe el bucket "restaurant-images". Ejecuta supabase/storage.sql en el editor SQL de Supabase.'
          : getErrorMessage(error);
      if (uploadedImagePath) {
        try {
          const { error: cleanupError } = await supabase.storage
            .from(IMAGE_BUCKET)
            .remove([uploadedImagePath]);
          if (cleanupError) {
            console.error(
              "No se pudo eliminar la imagen temporal.",
              cleanupError,
            );
            message += ` No se pudo eliminar la imagen temporal: ${getErrorMessage(
              cleanupError,
            )}`;
          }
        } catch (cleanupError) {
          console.error("No se pudo eliminar la imagen temporal.", cleanupError);
          message += ` No se pudo eliminar la imagen temporal: ${getErrorMessage(
            cleanupError,
          )}`;
        }
      }
      setFormError(`No se pudo guardar el restaurante. ${message}`);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="dialog-backdrop fixed inset-0 z-50 grid place-items-center bg-stone-950/50 p-3 backdrop-blur-sm sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        className="create-dialog w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-stone-50 p-5 shadow-2xl sm:p-7"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-dialog-title"
      >
        <div className="dialog-heading">
          <div>
            <h2 id="create-dialog-title">Agregar restaurante</h2>
          </div>
          <button
            className="close-dialog-button"
            type="button"
            aria-label="Cerrar formulario"
            onClick={onClose}
            disabled={saving}
          >
            <X size={18} />
          </button>
        </div>
        <form className="create-form" onSubmit={submitRestaurant}>
          <label>
            Nombre
            <input
              autoFocus
              required
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            Tipo de comida
            <input
              required
              maxLength={80}
              value={cuisine}
              onChange={(event) => setCuisine(event.target.value)}
            />
          </label>
          <label>
            Dirección
            <input
              required
              type="text"
              maxLength={250}
              autoComplete="street-address"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
          </label>
          <label>
            <span className="image-field-label">
              <ImagePlus size={15} aria-hidden="true" />
              Imagen (opcional)
            </span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              onChange={(event) => {
                const file = event.target.files?.[0] ?? null;
                if (
                  file &&
                  (!ALLOWED_IMAGE_TYPES.has(file.type) ||
                    file.size > 5 * 1024 * 1024)
                ) {
                  setFormError(
                    file.size > 5 * 1024 * 1024
                      ? "La imagen debe pesar 5 MB o menos."
                      : "Usa una imagen JPG, PNG, WebP o GIF.",
                  );
                  event.target.value = "";
                  return;
                }
                setFormError("");
                setImageFile(file);
              }}
            />
          </label>
          {imagePreview && (
            <div className="image-preview">
              <img src={imagePreview} alt="Vista previa" />
              <button
                type="button"
                onClick={() => setImageFile(null)}
                disabled={saving}
              >
                Quitar imagen
              </button>
            </div>
          )}
          {formError && (
            <p className="form-error" role="alert">
              {formError}
            </p>
          )}
          <div className="dialog-actions">
            <button
              className="cancel-button"
              type="button"
              onClick={onClose}
              disabled={saving}
            >
              Cancelar
            </button>
            <button
              className="create-submit-button"
              type="submit"
              disabled={saving}
            >
              {saving ? (
                <LoaderCircle className="loading-icon animate-spin motion-reduce:animate-none" size={16} />
              ) : (
                <Plus size={16} />
              )}
              {saving ? "Guardando..." : "Guardar restaurante"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}

function App() {
  const [isAdminRoute, setIsAdminRoute] = useState(
    () => window.location.pathname.replace(/\/+$/, "") === "/admin",
  );

  useEffect(() => {
    function syncRoute() {
      setIsAdminRoute(
        window.location.pathname.replace(/\/+$/, "") === "/admin",
      );
    }

    window.addEventListener("popstate", syncRoute);
    return () => window.removeEventListener("popstate", syncRoute);
  }, []);

  function navigate(path: string) {
    window.history.pushState(null, "", path);
    setIsAdminRoute(path === "/admin");
    window.scrollTo(0, 0);
  }

  return isAdminRoute ? (
    <AdminPage onNavigateHome={() => navigate("/")} />
  ) : (
    <RestaurantApp onNavigateAdmin={() => navigate("/admin")} />
  );
}

export default App;
