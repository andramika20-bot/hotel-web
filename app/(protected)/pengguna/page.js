import {
  approveUser,
  createUser,
  deleteUser,
  rejectUser,
  resetUserPassword,
  updateUser,
} from "../../actions";
import DeleteButton from "../../components/delete-button";
import pool from "../../lib/db";
import { requirePermission } from "../../lib/auth";
import { can, ROLE_LABELS } from "../../lib/permissions";

const USER_STATUS_LABELS = {
  menunggu: "Menunggu persetujuan",
  aktif: "Aktif",
  ditolak: "Ditolak",
  nonaktif: "Nonaktif",
};

export default async function UsersPage({ searchParams }) {
  const actor = await requirePermission("users:view");
  const params = await searchParams;
  const filter = params?.filter === "menunggu" ? "menunggu" : "semua";
  const [users] = await pool.execute(
    "SELECT id, nama, username, email, role, status, is_active FROM users ORDER BY id",
  );
  const pendingCount = users.filter((user) => user.status === "menunggu").length;
  const visibleUsers = filter === "menunggu"
    ? users.filter((user) => user.status === "menunggu")
    : users;
  const canUpdate = can(actor.role, "users:update");

  return (
    <>
      <div className="page-heading">
        <div><p className="eyebrow">Administrasi</p><h1>Kelola Pengguna</h1><p className="subtitle">Atur akun dan hak akses staf hotel.</p></div>
      </div>
      {can(actor.role, "users:create") && (
        <section className="card form-card" style={{ marginBottom: 20 }}>
          <div className="panel-heading"><div><p className="eyebrow">Akun baru</p><h2>Tambah pengguna</h2></div></div>
          <form action={createUser}>
            <div className="form-grid">
              <div className="field"><label htmlFor="nama">Nama lengkap</label><input id="nama" name="nama" required maxLength={100} /></div>
              <div className="field"><label htmlFor="username">Username</label><input id="username" name="username" required maxLength={50} autoComplete="off" /></div>
              <div className="field"><label htmlFor="password">Password sementara</label><input id="password" name="password" type="password" required minLength={12} maxLength={255} autoComplete="new-password" /></div>
              <div className="field"><label htmlFor="role">Role</label><select id="role" name="role" required defaultValue="resepsionis"><option value="admin">Admin</option><option value="manager">Manager</option><option value="resepsionis">Resepsionis</option></select></div>
            </div>
            <p className="table-secondary">Gunakan password minimal 12 karakter dan minta pengguna menggantinya saat pertama masuk.</p>
            <div className="form-actions"><button type="submit">Tambah pengguna</button></div>
          </form>
        </section>
      )}
      <nav className="users-tabs" aria-label="Filter pengguna">
        <a href="/pengguna" aria-current={filter === "semua" ? "page" : undefined}>Semua pengguna</a>
        <a href="/pengguna?filter=menunggu" aria-current={filter === "menunggu" ? "page" : undefined}>
          Menunggu persetujuan <span className="users-pending-count">{pendingCount}</span>
        </a>
      </nav>
      <section className="card">
        <div className="panel-heading">
          <h2>{filter === "menunggu" ? "Menunggu persetujuan" : "Daftar pengguna"}</h2>
        </div>
        {visibleUsers.length === 0 ? (
          <div className="empty-state">
            {filter === "menunggu" ? "Tidak ada pendaftaran yang menunggu persetujuan." : "Belum ada pengguna terdaftar."}
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Nama</th><th>Username</th><th>Email</th><th>Role</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>{visibleUsers.map((user) => {
                const isCurrentUser = Number(user.id) === actor.userId;
                const isPending = user.status === "menunggu";
                return (
                  <tr key={user.id}>
                    <td className="table-primary">{user.nama}</td>
                    <td>{user.username}</td>
                    <td>{user.email || "—"}</td>
                    <td><span className={`role-badge role-${user.role}`}>{ROLE_LABELS[user.role]}</span></td>
                    <td><span className={`badge badge-${user.status}`}>{USER_STATUS_LABELS[user.status] || "Tidak diketahui"}</span></td>
                    <td>
                      {canUpdate && isPending ? (
                        <div className="user-actions pending-user-actions">
                          <form action={approveUser} className="user-approval-form">
                            <input type="hidden" name="id" value={user.id} />
                            <label>
                              Role saat disetujui
                              <select name="role" defaultValue="resepsionis">
                                <option value="resepsionis">Resepsionis</option>
                                <option value="manager">Manager</option>
                                <option value="admin">Admin</option>
                              </select>
                            </label>
                            <button type="submit">Setujui</button>
                          </form>
                          <DeleteButton
                            action={rejectUser}
                            id={user.id}
                            label="Tolak"
                            confirmMessage={`Tolak pendaftaran ${user.username}?`}
                          />
                          {can(actor.role, "users:delete") && (
                            <DeleteButton
                              action={deleteUser}
                              id={user.id}
                              confirmMessage={`Hapus akun ${user.username}?`}
                            />
                          )}
                        </div>
                      ) : canUpdate ? <div className="user-actions">
                        <details className="user-edit">
                          <summary>Edit akses</summary>
                          <form action={updateUser} className="user-edit-form">
                            <input type="hidden" name="id" value={user.id} />
                            <label>Nama<input name="nama" defaultValue={user.nama} required maxLength={100} /></label>
                            <label>Username<input name="username" defaultValue={user.username} required maxLength={50} /></label>
                            {isCurrentUser ? (
                              <>
                                <input type="hidden" name="role" value={user.role} />
                                <input type="hidden" name="is_active" value="1" />
                                <p className="table-secondary">Role dan status akun sendiri tidak dapat diubah.</p>
                              </>
                            ) : (
                              <>
                                <label>Role<select name="role" defaultValue={user.role}><option value="admin">Admin</option><option value="manager">Manager</option><option value="resepsionis">Resepsionis</option></select></label>
                                <label>Status<select name="is_active" defaultValue={user.is_active ? "1" : "0"}><option value="1">Aktif</option><option value="0">Nonaktif</option></select></label>
                              </>
                            )}
                            <button type="submit">Simpan pengguna</button>
                          </form>
                        </details>
                        <details className="user-edit">
                          <summary>Reset password</summary>
                          <form action={resetUserPassword} className="user-edit-form">
                            <input type="hidden" name="id" value={user.id} />
                            <label>Password baru<input name="password" type="password" required minLength={12} maxLength={255} autoComplete="new-password" /></label>
                            <button type="submit">Simpan password</button>
                          </form>
                        </details>
                        {can(actor.role, "users:delete") && !isCurrentUser && (
                          <DeleteButton action={deleteUser} id={user.id} confirmMessage={`Hapus akun ${user.username}? Jika akun memiliki riwayat booking, nonaktifkan akun sebagai gantinya.`} />
                        )}
                      </div> : <span className="table-secondary">Lihat saja</span>}
                    </td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
