"use client";

export default function DeleteButton({ action, id, label = "Hapus", confirmMessage }) {
  return (
    <form
      action={action}
      onSubmit={(event) => {
        const message = confirmMessage || "Yakin ingin menghapus data ini?";
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <button className={label === "Hapus" ? "danger" : "secondary"} type="submit">{label}</button>
    </form>
  );
}
