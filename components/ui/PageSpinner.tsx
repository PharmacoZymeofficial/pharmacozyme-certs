import Icon from "./Icon";

/** Full-page loading fallback for the public certificate routes. */
export default function PageSpinner() {
  return (
    <div className="pz-root min-h-screen flex items-center justify-center" aria-busy="true" aria-label="Loading">
      <Icon name="loader" size={40} className="animate-spin text-pz-mid" />
    </div>
  );
}
