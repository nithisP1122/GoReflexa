'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { AdminNavbar } from '../../components/AdminNavbar';
import { AdminSidebar } from '../../components/AdminSidebar';
import { ProofViewerModal } from '../../components/ProofViewerModal';
import { adminService } from '../../services/adminService';
import { PlatformProof } from '../../types';
import { getMediaUrl } from '../../utils/media';
import { Camera, Video, FileText, Trash2, Eye, ShieldCheck } from 'lucide-react';

export default function AdminProofsPage() {
  const { isAuthenticated, isLoading } = useAdminAuth();
  const router = useRouter();

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [proofs, setProofs] = useState<PlatformProof[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedProof, setSelectedProof] = useState<PlatformProof | null>(null);
  const [typeFilter, setTypeFilter] = useState('All');

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push('/login');
    }
  }, [isLoading, isAuthenticated, router]);

  const loadProofs = async () => {
    try {
      setLoading(true);
      const res = await adminService.getProofs({
        proofType: typeFilter !== 'All' ? typeFilter : undefined,
      });
      if (res.success && res.data) {
        setProofs(res.data.proofs || []);
      }
    } catch (err) {
      console.error('Failed to load proofs:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadProofs();
    }
  }, [isAuthenticated, typeFilter]);

  const handleDeleteProof = async (id: string) => {
    if (confirm('Delete this proof record?')) {
      try {
        await adminService.deleteProof(id);
        await loadProofs();
      } catch (err) {
        console.error('Failed to delete proof:', err);
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0C] text-[#FFFFFF] flex flex-col font-sans">
      <AdminNavbar onMenuToggle={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />

      <div className="flex flex-1">
        <AdminSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

        <main className="flex-1 p-4 md:p-8 max-w-7xl mx-auto w-full space-y-6">
          <div className="flex items-center justify-between border-b border-[#2C2D31] pb-4">
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold font-serif text-[#FFFFFF]">Proof Verification Gallery</h1>
              <p className="text-xs md:text-sm text-[#8A8D93] mt-1">
                Inspect, review, and moderate submitted user proof evidence (Photos, Notes, and Videos).
              </p>
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-2xl border border-[#2C2D31] bg-[#141416] px-3.5 py-2 text-xs text-[#FFFFFF] focus:border-[#A63D46] focus:outline-none"
            >
              <option value="All">All Proof Types</option>
              <option value="photo">Photo Proofs</option>
              <option value="note">Note Reflections</option>
              <option value="video">Video Proofs</option>
            </select>
          </div>

          {loading ? (
            <div className="flex py-12 justify-center">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#A63D46] border-t-transparent" />
            </div>
          ) : proofs.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {proofs.map((proof) => {
                const fullMediaUrl = getMediaUrl(proof.mediaUrl);

                return (
                  <div
                    key={proof._id}
                    className="flex flex-col justify-between rounded-3xl border border-[#2C2D31] bg-[#141416] p-5 shadow-xs hover:shadow-md transition"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center space-x-1 rounded-md bg-[#1A1A1D] px-2.5 py-0.5 text-[11px] font-bold text-[#A63D46] capitalize border border-[#2C2D31]">
                          {proof.proofType === 'photo' ? (
                            <Camera className="h-3 w-3 mr-1 text-[#A63D46]" />
                          ) : proof.proofType === 'video' ? (
                            <Video className="h-3 w-3 mr-1 text-[#A63D46]" />
                          ) : (
                            <FileText className="h-3 w-3 mr-1 text-[#A63D46]" />
                          )}
                          <span>{proof.proofType}</span>
                        </span>
                        <span className="text-[11px] text-[#8A8D93]">
                          {new Date(proof.createdAt).toLocaleDateString()}
                        </span>
                      </div>

                      {/* Media preview thumbnail */}
                      {proof.proofType === 'photo' && fullMediaUrl && (
                        <div className="my-3 h-36 w-full overflow-hidden rounded-2xl bg-[#141416] border border-[#2C2D31]">
                          <img src={fullMediaUrl} alt="Proof" className="h-full w-full object-cover" />
                        </div>
                      )}

                      {proof.proofType === 'video' && fullMediaUrl && (
                        <div className="my-3 h-36 w-full overflow-hidden rounded-2xl bg-black flex items-center justify-center">
                          <Video className="h-10 w-10 text-white opacity-80" />
                        </div>
                      )}

                      {proof.proofType === 'note' && (
                        <div className="my-3 rounded-2xl bg-[#141416] p-3 border border-[#2C2D31]">
                          <p className="text-xs text-[#FFFFFF] line-clamp-3 italic">
                            &quot;{proof.note}&quot;
                          </p>
                        </div>
                      )}

                      <h4 className="text-sm font-bold font-serif text-[#FFFFFF] mt-2">
                        {proof.habit?.name || 'Habit Session'}
                      </h4>
                      <p className="text-xs text-[#8A8D93]">
                        Submitted by: <strong className="text-[#FFFFFF]">{proof.user?.name}</strong> (@{proof.user?.username})
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#2C2D31] flex items-center justify-between">
                      <button
                        onClick={() => setSelectedProof(proof)}
                        className="flex items-center space-x-1 text-xs font-bold text-[#A63D46] hover:underline"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Inspect Full Proof</span>
                      </button>

                      <button
                        onClick={() => handleDeleteProof(proof._id)}
                        className="rounded-xl p-1.5 text-[#8A8D93] hover:bg-[#141416] hover:text-[#A63D46]"
                        title="Delete"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-3xl border-2 border-dashed border-[#2C2D31] bg-[#141416] p-12 text-center">
              <ShieldCheck className="mx-auto h-12 w-12 text-[#8A8D93] mb-3" />
              <h3 className="text-base font-bold font-serif text-[#FFFFFF]">No Proof Submissions Found</h3>
              <p className="text-xs text-[#8A8D93] mt-1">Verified user submissions will show up here.</p>
            </div>
          )}
        </main>
      </div>

      <ProofViewerModal
        proof={selectedProof}
        onClose={() => setSelectedProof(null)}
        onDelete={handleDeleteProof}
      />
    </div>
  );
}
