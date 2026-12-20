import { useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarDays,
  Check,
  ImagePlus,
  LoaderCircle,
  MapPin,
  MessageCircle,
  Star,
  UserRound,
  X,
} from "lucide-react";
import { supabase } from "../lib/supabase";

const AUTHOR_STORAGE_KEY = "sobremesa-review-author";
const IMAGE_BUCKET = "restaurant-images";
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export type RestaurantReview = {
  id: string;
  author: string;
  rating: number;
  approximatePrice: number | null;
  wouldReturn: boolean | null;
  favoriteDish: string | null;
  comment: string | null;
  imageUrl: string | null;
  createdAt: string;
};

type ReviewRow = {
  id: string;
  autor: string;
  calificacion: number;
  precio_aproximado: number | string | null;
  volveria: boolean | null;
  platillo_favorito: string | null;
  comentario: string | null;
  imagen_path: string | null;
  created_at: string;
};

type RestaurantDetailProps = {
  restaurant: {
    id: string;
    name: string;
    address: string | null;
    imageUrl: string | null;
    status: string;
    visitDate: string | null;
  };
  onClose: () => void;
  onReviewAdded: (review: RestaurantReview, visitDate?: string) => void;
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

function readSavedAuthor() {
  try {
    return localStorage.getItem(AUTHOR_STORAGE_KEY) ?? "";
  } catch (error) {
    console.error("No se pudo leer el autor guardado.", error);
    return "";
  }
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat("es", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(date));
}

function getToday() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function mapReview(row: ReviewRow): RestaurantReview {
  const approximatePrice =
    row.precio_aproximado === null ? null : Number(row.precio_aproximado);
  return {
    id: row.id,
    author: row.autor,
    rating: row.calificacion,
    approximatePrice:
      approximatePrice !== null && Number.isFinite(approximatePrice)
        ? approximatePrice
        : null,
    wouldReturn: row.volveria,
    favoriteDish: row.platillo_favorito,
    comment: row.comentario,
    imageUrl: null,
    createdAt: row.created_at,
  };
}

function RestaurantDetail({
  restaurant,
  onClose,
  onReviewAdded,
}: RestaurantDetailProps) {
  const [reviews, setReviews] = useState<RestaurantReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [author, setAuthor] = useState(readSavedAuthor);
  const [rating, setRating] = useState(0);
  const [approximatePrice, setApproximatePrice] = useState("");
  const [wouldReturn, setWouldReturn] = useState<boolean | null>(null);
  const [favoriteDish, setFavoriteDish] = useState("");
  const [comment, setComment] = useState("");
  const [reviewImage, setReviewImage] = useState<File | null>(null);
  const [reviewImagePreview, setReviewImagePreview] = useState<string | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [authorStorageError, setAuthorStorageError] = useState("");
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [expandedImage, setExpandedImage] = useState<{
    url: string;
    alt: string;
  } | null>(null);

  useEffect(() => {
    if (!expandedImage) return;

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") setExpandedImage(null);
    }

    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [expandedImage]);

  useEffect(() => {
    if (!reviewImage) {
      setReviewImagePreview(null);
      return;
    }

    const previewUrl = URL.createObjectURL(reviewImage);
    setReviewImagePreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [reviewImage]);

  useEffect(() => {
    let active = true;

    async function loadReviews() {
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
          .from("resenas")
          .select(
            "id, autor, calificacion, precio_aproximado, volveria, platillo_favorito, comentario, imagen_path, created_at",
          )
          .eq("restaurante_id", restaurant.id)
          .order("created_at", { ascending: false });

        if (error) throw error;
        const rows = (data ?? []) as ReviewRow[];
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

        if (active) {
          setReviews(
            rows.map((row) => ({
              ...mapReview(row),
              imageUrl: row.imagen_path
                ? imageUrls.get(row.imagen_path) ?? null
                : null,
            })),
          );
        }
      } catch (error) {
        console.error("No se pudieron cargar las reseñas.", error);
        if (active) {
          setLoadError(
            `No se pudieron cargar las reseñas. ${getErrorMessage(error)}`,
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadReviews();
    return () => {
      active = false;
    };
  }, [restaurant.id, reloadKey]);

  function updateAuthor(value: string) {
    setAuthor(value);
    try {
      localStorage.setItem(AUTHOR_STORAGE_KEY, value);
      setAuthorStorageError("");
    } catch (error) {
      console.error("No se pudo guardar el autor en este navegador.", error);
      setAuthorStorageError(
        "No se pudo recordar el nombre en este navegador.",
      );
    }
  }

  async function submitReview(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    setNotice("");
    setNoticeIsError(false);

    if (!supabase) {
      setFormError(
        "Configura VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en tu archivo .env.",
      );
      return;
    }
    if (rating < 1 || rating > 5 || wouldReturn === null) {
      setFormError("Selecciona una calificación e indica si volverías al restaurante.");
      return;
    }

    setSaving(true);
    const visitDate = reviews.length === 0 ? getToday() : undefined;
    const createdAt = new Date().toISOString();
    let uploadedImagePath: string | null = null;
    try {
      let imageUrl: string | null = null;
      if (reviewImage) {
        const extension =
          reviewImage.name
            .split(".")
            .pop()
            ?.toLowerCase()
            .replace(/[^a-z0-9]/g, "") || "img";
        const imagePath = `${restaurant.id}/${crypto.randomUUID()}.${extension}`;
        const { error: uploadError } = await supabase.storage
          .from(IMAGE_BUCKET)
          .upload(imagePath, reviewImage, {
            cacheControl: "86400",
            contentType: reviewImage.type,
            upsert: false,
          });
        if (uploadError) throw uploadError;
        uploadedImagePath = imagePath;

        const { data: signedImage, error: signedImageError } =
          await supabase.storage
            .from(IMAGE_BUCKET)
            .createSignedUrl(imagePath, 60 * 60 * 24);
        if (signedImageError) throw signedImageError;
        imageUrl = signedImage.signedUrl;
      }

      const { error } = await supabase.from("resenas").insert({
        restaurante_id: restaurant.id,
        autor: author.trim(),
        calificacion: rating,
        precio_aproximado: Number(approximatePrice),
        volveria: wouldReturn,
        platillo_favorito: favoriteDish.trim() || null,
        comentario: comment.trim() || null,
        imagen_path: uploadedImagePath,
      });

      if (error) throw error;

      const newReview: RestaurantReview = {
        id: crypto.randomUUID(),
        author: author.trim(),
        rating,
        approximatePrice: Number(approximatePrice),
        wouldReturn,
        favoriteDish: favoriteDish.trim() || null,
        comment: comment.trim() || null,
        imageUrl,
        createdAt,
      };

      let visitUpdateMessage = "";
      if (visitDate) {
        const { data, error: visitError } = await supabase
          .from("restaurantes")
          .update({ estado: "visitado", fecha_visita: visitDate })
          .eq("id", restaurant.id)
          .select("id")
          .maybeSingle();

        if (visitError || !data) {
          const errorMessage = visitError
            ? getErrorMessage(visitError)
            : "No se encontró el restaurante o no tienes permiso para actualizarlo.";
          console.error(
            "La reseña se guardó, pero no se pudo actualizar el estado del restaurante.",
            visitError ?? errorMessage,
          );
          visitUpdateMessage = ` La reseña se guardó, pero no se pudo marcar el restaurante como visitado. ${errorMessage}`;
        }
      }

      setReviews((current) => [newReview, ...current]);
      onReviewAdded(newReview, visitDate && !visitUpdateMessage ? visitDate : undefined);
      setRating(0);
      setApproximatePrice("");
      setWouldReturn(null);
      setFavoriteDish("");
      setComment("");
      setReviewImage(null);
      setNoticeIsError(Boolean(visitUpdateMessage));
      setNotice(
        visitUpdateMessage
          ? `Reseña guardada.${visitUpdateMessage}`
          : "Reseña guardada.",
      );
    } catch (error) {
      console.error("No se pudo guardar la reseña.", error);
      let errorMessage = getErrorMessage(error);
      if (/bucket not found/i.test(errorMessage)) {
        errorMessage = `No existe el bucket "${IMAGE_BUCKET}". Ejecuta supabase/storage.sql en Supabase.`;
      }
      if (uploadedImagePath) {
        try {
          const { error: cleanupError } = await supabase.storage
            .from(IMAGE_BUCKET)
            .remove([uploadedImagePath]);
          if (cleanupError) {
            console.error(
              "No se pudo eliminar la imagen temporal de la reseña.",
              cleanupError,
            );
            errorMessage += ` No se pudo eliminar la imagen temporal: ${getErrorMessage(
              cleanupError,
            )}`;
          }
        } catch (cleanupError) {
          console.error(
            "No se pudo eliminar la imagen temporal de la reseña.",
            cleanupError,
          );
          errorMessage += ` No se pudo eliminar la imagen temporal: ${getErrorMessage(
            cleanupError,
          )}`;
        }
      }
      setFormError(
        `No se pudo guardar la reseña. ${errorMessage}`,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="dialog-backdrop detail-backdrop fixed inset-0 z-50 grid place-items-center bg-stone-950/50 p-3 backdrop-blur-sm sm:p-5"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <section
        className="detail-dialog w-full max-w-2xl overflow-y-auto rounded-2xl border border-stone-200 bg-stone-50 p-5 shadow-2xl sm:p-7"
        role="dialog"
        aria-modal="true"
        aria-labelledby="restaurant-detail-title"
      >
        <header className="detail-header">
          <div className="detail-title">
            <h2 id="restaurant-detail-title">{restaurant.name}</h2>
            {restaurant.address && (
              <p className="detail-address">
                <MapPin size={14} aria-hidden="true" />
                {restaurant.address}
              </p>
            )}
          </div>
          <button
            className="close-dialog-button"
            type="button"
            aria-label="Cerrar reseñas"
            onClick={onClose}
            disabled={saving}
          >
            <X size={18} />
          </button>
        </header>
        {restaurant.imageUrl && (
          <button
            type="button"
            className="detail-image-button"
            aria-label={`Ampliar imagen de ${restaurant.name}`}
            onClick={() => {
              const imageUrl = restaurant.imageUrl;
              if (!imageUrl) return;
              setExpandedImage({
                url: imageUrl,
                alt: `Imagen de ${restaurant.name}`,
              });
            }}
          >
            <img
              className="detail-image"
              src={restaurant.imageUrl}
              alt=""
            />
          </button>
        )}
        <div className="detail-meta">
          <span
            className={`status-badge ${
              restaurant.status === "visitado" ? "visited" : "pending"
            }`}
          >
            {restaurant.status === "visitado" ? (
              <Check size={13} aria-hidden="true" />
            ) : null}
            {restaurant.status === "visitado" ? "Visitado" : "Pendiente"}
          </span>
          {restaurant.visitDate && (
            <span className="visit-date">
              <CalendarDays size={14} aria-hidden="true" />
              Visitado el {formatDate(`${restaurant.visitDate}T12:00:00`)}
            </span>
          )}
        </div>

        <section className="reviews-section" aria-labelledby="reviews-title">
          <h3 id="reviews-title">
            <MessageCircle size={17} aria-hidden="true" />
            Reseñas <span>{reviews.length}</span>
          </h3>
          {loadError ? (
            <div
              className="my-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-950"
              role="alert"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="mt-0.5 shrink-0 text-rose-700" size={17} />
                <p className="text-xs leading-5">{loadError}</p>
              </div>
              <button
                type="button"
                className="mt-3 min-h-9 rounded-lg border border-rose-300 bg-white px-3 text-xs font-semibold text-rose-900 hover:bg-rose-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
                onClick={() => setReloadKey((key) => key + 1)}
              >
                Reintentar
              </button>
            </div>
          ) : loading ? (
            <div
              className="grid gap-3 py-3"
              role="status"
              aria-live="polite"
              aria-label="Cargando reseñas"
            >
              <span className="sr-only">Cargando reseñas...</span>
              {[0, 1].map((item) => (
                <div
                  className="animate-pulse rounded-xl border border-stone-200 bg-white p-4 motion-reduce:animate-none"
                  key={item}
                >
                  <div className="flex justify-between gap-4">
                    <div className="h-4 w-28 rounded bg-stone-200" />
                    <div className="h-3 w-20 rounded bg-stone-100" />
                  </div>
                  <div className="mt-3 h-4 w-24 rounded bg-amber-100" />
                  <div className="mt-4 h-3 w-full rounded bg-stone-100" />
                </div>
              ))}
            </div>
          ) : reviews.length ? (
            <div className="reviews-list">
              {reviews.map((review) => (
                <article className="review-card" key={review.id}>
                  <div className="review-card-header">
                    <span className="review-author">
                      <UserRound size={15} aria-hidden="true" />
                      {review.author}
                    </span>
                    <time dateTime={review.createdAt}>
                      {formatDate(review.createdAt)}
                    </time>
                  </div>
                  <div className="review-rating" aria-label={`${review.rating} de 5 estrellas`}>
                    {Array.from({ length: 5 }, (_, index) => (
                      <Star
                        key={index}
                        size={14}
                        fill={index < review.rating ? "currentColor" : "none"}
                      />
                    ))}
                    <span>{review.rating}/5</span>
                  </div>
                  <dl className="review-facts">
                    {review.approximatePrice !== null && (
                      <div>
                        <dt>Precio aprox.</dt>
                        <dd>
                          $
                          {new Intl.NumberFormat("es-AR", {
                            maximumFractionDigits: 0,
                          }).format(review.approximatePrice)}
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt>¿Volvería?</dt>
                      <dd>
                        {review.wouldReturn === null
                          ? "Sin dato"
                          : review.wouldReturn
                            ? "Sí"
                            : "No"}
                      </dd>
                    </div>
                    {review.favoriteDish && (
                      <div>
                        <dt>Comida</dt>
                        <dd>{review.favoriteDish}</dd>
                      </div>
                    )}
                  </dl>
                  {review.comment && (
                    <p className="review-comment">“{review.comment}”</p>
                  )}
                  {review.imageUrl && (
                    <button
                      type="button"
                      className="mt-3 block w-full cursor-zoom-in overflow-hidden rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
                      aria-label={`Ampliar foto de la reseña de ${review.author}`}
                      onClick={() => {
                        const imageUrl = review.imageUrl;
                        if (!imageUrl) return;
                        setExpandedImage({
                          url: imageUrl,
                          alt: review.favoriteDish
                            ? `Foto de ${review.favoriteDish}`
                            : `Foto de la reseña de ${review.author}`,
                        });
                      }}
                    >
                      <img
                        className="max-h-64 w-full rounded-lg object-cover transition hover:brightness-95"
                        src={review.imageUrl}
                        alt=""
                        loading="lazy"
                      />
                    </button>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <p className="no-reviews">
              Sin reseñas.
            </p>
          )}
        </section>

        {!loading && !loadError && (
          <section className="review-form-section" aria-labelledby="review-form-title">
            <h3 id="review-form-title">Nueva reseña</h3>
            <form className="review-form" onSubmit={submitReview}>
              <label className="review-field">
                Tu nombre
                <input
                  required
                  maxLength={100}
                  autoComplete="name"
                  value={author}
                  onChange={(event) => updateAuthor(event.target.value)}
                />
              </label>
              {authorStorageError && (
                <p
                  className="storage-warning rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900 sm:col-span-2"
                  role="status"
                >
                  {authorStorageError}
                </p>
              )}
              <fieldset className="review-rating-fieldset">
                <legend>Calificación</legend>
                <div className="rating-inputs">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <label key={value} title={`${value} ${value === 1 ? "estrella" : "estrellas"}`}>
                      <input
                        type="radio"
                        name="rating"
                        value={value}
                        checked={rating === value}
                        onChange={() => setRating(value)}
                        required
                      />
                      <Star
                        size={25}
                        fill={value <= rating ? "currentColor" : "none"}
                      />
                      <span className="visually-hidden">
                        {value} {value === 1 ? "estrella" : "estrellas"}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="review-field">
                Precio aprox. por persona
                <span className="price-input-wrap">
                  <span>$</span>
                  <input
                    required
                    type="number"
                    min="0"
                    step="1"
                    inputMode="decimal"
                    value={approximatePrice}
                    onChange={(event) =>
                      setApproximatePrice(event.target.value)
                    }
                    placeholder="15000"
                  />
                </span>
              </label>
              <fieldset className="return-fieldset">
                <legend>¿Volverías?</legend>
                <div className="return-options">
                  {[true, false].map((value) => (
                    <button
                      key={String(value)}
                      type="button"
                      className={
                        wouldReturn === value ? "return-selected" : ""
                      }
                      aria-pressed={wouldReturn === value}
                      onClick={() => setWouldReturn(value)}
                    >
                      {value ? "Sí, volvería" : "No volvería"}
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className="review-field">
                Comida <span className="optional-label">Opcional</span>
                <input
                  maxLength={120}
                  value={favoriteDish}
                  onChange={(event) => setFavoriteDish(event.target.value)}
                />
              </label>
              <label className="review-field">
                Comentario <span className="optional-label">Opcional</span>
                <textarea
                  maxLength={1000}
                  rows={3}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                />
              </label>
              <label className="review-field sm:col-span-2">
                <span className="inline-flex items-center gap-1.5">
                  <ImagePlus size={14} aria-hidden="true" />
                  Imagen <span className="optional-label">Opcional</span>
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  disabled={saving}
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
                      setReviewImage(null);
                      return;
                    }
                    setFormError("");
                    setReviewImage(file);
                  }}
                  className="block w-full cursor-pointer rounded-lg border border-stone-200 bg-white text-xs text-stone-600 file:mr-3 file:min-h-10 file:cursor-pointer file:border-0 file:border-r file:border-stone-200 file:bg-stone-100 file:px-3 file:text-xs file:font-semibold file:text-stone-700 hover:file:bg-stone-200 disabled:cursor-not-allowed disabled:opacity-60"
                />
              </label>
              {reviewImagePreview && (
                <div className="flex items-center gap-3 sm:col-span-2">
                  <img
                    className="h-16 w-20 rounded-lg object-cover"
                    src={reviewImagePreview}
                    alt="Vista previa de la imagen de la reseña"
                  />
                  <button
                    type="button"
                    className="text-xs font-medium text-rose-700 hover:text-rose-900 disabled:opacity-50"
                    onClick={() => setReviewImage(null)}
                    disabled={saving}
                  >
                    Quitar imagen
                  </button>
                </div>
              )}
              {formError && (
                <p
                  className="form-error rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 sm:col-span-2"
                  role="alert"
                >
                  {formError}
                </p>
              )}
              {notice && (
                <p
                  className={`review-notice rounded-lg border p-3 text-xs leading-5 sm:col-span-2 ${
                    noticeIsError
                      ? "border-amber-200 bg-amber-50 text-amber-950"
                      : "border-emerald-200 bg-emerald-50 text-emerald-950"
                  }`}
                  role={noticeIsError ? "alert" : "status"}
                >
                  {notice}
                </p>
              )}
              <button
                className="create-submit-button review-submit"
                type="submit"
                disabled={saving}
              >
                {saving ? (
                  <LoaderCircle className="loading-icon animate-spin motion-reduce:animate-none" size={16} />
                ) : (
                  <Check size={16} />
                )}
                {saving ? "Guardando..." : "Publicar reseña"}
              </button>
            </form>
          </section>
        )}
      </section>
      {expandedImage && (
        <div
          className="review-image-lightbox"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setExpandedImage(null);
            }
          }}
        >
          <section
            className="relative flex max-h-full max-w-full items-center justify-center"
            role="dialog"
            aria-modal="true"
            aria-label="Imagen ampliada"
          >
            <button
              type="button"
              className="absolute right-2 top-2 z-10 grid h-10 w-10 place-items-center rounded-full bg-black/70 text-white hover:bg-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:right-3 sm:top-3"
              aria-label="Cerrar imagen ampliada"
              onClick={() => setExpandedImage(null)}
            >
              <X size={20} />
            </button>
            <img
              className="max-h-[90dvh] max-w-[94vw] rounded-lg object-contain shadow-2xl"
              src={expandedImage.url}
              alt={expandedImage.alt}
            />
          </section>
        </div>
      )}
    </div>
  );
}

export default RestaurantDetail;
