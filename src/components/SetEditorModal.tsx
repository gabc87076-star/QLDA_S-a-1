import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Save,
  Plus,
  Trash2,
  Edit3,
  Eye,
  Check,
  AlertTriangle,
  ImageIcon,
  Upload,
  Soup,
  Flame,
  Layers,
  UtensilsCrossed,
  Sparkles,
  Heart,
  Coffee,
  IceCream,
  Info,
  Tag,
  FileText,
  Lock,
  Search,
} from 'lucide-react';
import { ComboSet, SetType, SetDishCategory, SetDishEntry } from '../types';
import { useApp } from '../context/AppContext';

interface SetEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialSet: ComboSet | null;
  isCreatingNew?: boolean;
  canEditPrices?: boolean;
  canAddSet?: boolean;
  currentUserRole?: 'owner' | 'manager' | 'staff';
  onSave: (updatedSet: ComboSet) => Promise<void> | void;
  formatVND: (amount: number) => string;
}

export const ALL_DISH_CATEGORIES: SetDishCategory[] = [
  'Nước lẩu',
  'Món thịt',
  'Rau, nấm, đồ chay',
  'Đồ viên',
  'Món khai vị',
  'Panchan',
  'Nước chấm',
  'Hoa quả',
  'Đồ uống',
  'Tráng miệng',
  'Món đặc biệt',
];

const CATEGORY_ICONS: Record<SetDishCategory, React.ReactNode> = {
  'Nước lẩu': <Soup className="w-4 h-4 text-[#E85B0C]" />,
  'Món thịt': <Flame className="w-4 h-4 text-red-600" />,
  'Rau, nấm, đồ chay': <Layers className="w-4 h-4 text-emerald-600" />,
  'Đồ viên': <UtensilsCrossed className="w-4 h-4 text-amber-600" />,
  'Món khai vị': <Sparkles className="w-4 h-4 text-yellow-600" />,
  'Panchan': <Heart className="w-4 h-4 text-rose-500" />,
  'Nước chấm': <UtensilsCrossed className="w-4 h-4 text-indigo-500" />,
  'Hoa quả': <Layers className="w-4 h-4 text-teal-600" />,
  'Đồ uống': <Coffee className="w-4 h-4 text-blue-500" />,
  'Tráng miệng': <IceCream className="w-4 h-4 text-purple-500" />,
  'Món đặc biệt': <Sparkles className="w-4 h-4 text-amber-500" />,
};

// Preset images for Set banner selection
const PRESET_SET_IMAGES = [
  {
    label: 'Buffet Lẩu 149K (Tiêu chuẩn)',
    url: 'https://images.unsplash.com/photo-1547928576-a4a33237cbc3?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Buffet Lẩu 199K (Thịt bò tươi)',
    url: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Buffet Lẩu 219K (Hải sản & Bò)',
    url: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Buffet Cao Cấp 299K (Setra đặc quyền)',
    url: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Buffet Quầy Line & Kem 39K',
    url: 'https://images.unsplash.com/photo-1501443762994-82bd5dace89a?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Nồi Lẩu 2 Ngăn Nghi Ngút Khói',
    url: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=800&q=80',
  },
];

// Helper: extract all dishes from a ComboSet into unified SetDishEntry list,
// automatically resolving category from shared masterDishes if available
export const extractDishesFromSet = (
  set: ComboSet | null,
  masterDishes?: SetDishEntry[]
): SetDishEntry[] => {
  if (!set) return [];

  // If set already has lossless dishEntries saved from editor, use them directly
  // while syncing category if updated in shared masterDishes catalog
  if (set.dishEntries && Array.isArray(set.dishEntries)) {
    return set.dishEntries.map((entry, i) => {
      const clean = entry.name.toLowerCase().trim();
      const matched = masterDishes?.find(
        (m) => m.name.toLowerCase().trim() === clean
      );
      return {
        ...entry,
        id: entry.id || `dish-${i + 1}-${entry.name}`,
        category: matched ? matched.category : entry.category,
      };
    });
  }

  const entries: SetDishEntry[] = [];
  const seenNames = new Set<string>();
  let idx = 1;

  const pushDish = (
    name: string,
    fallbackCategory: SetDishCategory,
    fallbackDesc?: string,
    imageUrl?: string,
    highlight?: boolean
  ) => {
    const clean = name.toLowerCase().trim();
    if (!clean || seenNames.has(clean)) return;
    seenNames.add(clean);

    const matched = masterDishes?.find((m) => m.name.toLowerCase().trim() === clean);
    entries.push({
      id: `dish-${idx++}-${name}`,
      name: matched ? matched.name : name,
      category: matched ? matched.category : fallbackCategory,
      description:
        fallbackDesc !== undefined && fallbackDesc !== ''
          ? fallbackDesc
          : matched?.description || '',
      imageUrl: imageUrl || matched?.imageUrl,
      highlight: highlight ?? matched?.highlight,
    });
  };

  // 1. Nước lẩu
  set.broths?.forEach((b) => {
    pushDish(b.name, 'Nước lẩu', b.tag || b.description || '', b.imageUrl);
  });

  // 2. Món thịt
  set.meats?.forEach((m) => {
    pushDish(
      m.name,
      'Món thịt',
      m.category || m.description || '',
      m.imageUrl,
      m.highlight
    );
  });

  // 3. Rau, nấm, đồ chay
  set.veggiesAndMushrooms?.forEach((v) => {
    pushDish(v, 'Rau, nấm, đồ chay', '');
  });

  // 4. Đồ viên
  set.meatballs?.forEach((mb) => {
    pushDish(mb, 'Đồ viên', '');
  });

  // 5. Món khai vị
  set.appetizers?.forEach((app) => {
    pushDish(
      app.name,
      'Món khai vị',
      app.category || app.description || '',
      app.imageUrl,
      app.highlight
    );
  });

  // 6. Panchan
  set.panchan?.forEach((p) => {
    pushDish(p, 'Panchan', '');
  });

  // 7. Nước chấm
  set.sauces?.forEach((s) => {
    pushDish(s, 'Nước chấm', '');
  });

  // 8. Hoa quả
  set.drinksAndDesserts?.fruits?.forEach((f) => {
    pushDish(f, 'Hoa quả', '');
  });

  // 9. Đồ uống
  set.drinksAndDesserts?.drinks?.forEach((d) => {
    pushDish(d, 'Đồ uống', '');
  });

  // 10. Tráng miệng
  set.drinksAndDesserts?.desserts?.forEach((ds) => {
    pushDish(ds, 'Tráng miệng', '');
  });

  if (set.drinksAndDesserts?.iceCream) {
    pushDish(
      set.drinksAndDesserts.iceCream,
      'Tráng miệng',
      'Kem que không giới hạn'
    );
  }

  // 11. Món đặc biệt
  set.specialSection?.items?.forEach((sp) => {
    pushDish(
      sp.name,
      'Món đặc biệt',
      sp.category || set.specialSection?.title || '',
      sp.imageUrl,
      sp.highlight ?? true
    );
  });

  return entries;
};

// Helper: map edited fields and dish entries back into ComboSet
export const buildComboSetFromEditor = (
  originalSet: ComboSet | null,
  form: {
    name: string;
    adultPrice: number;
    childPrice: number;
    description: string;
    imageUrl: string;
    isSelling: boolean;
    badge: 'TIÊU CHUẨN' | 'PHỔ BIẾN' | 'NÂNG CẤP' | 'CAO CẤP';
    badgeNote: string;
    type: SetType;
  },
  dishes: SetDishEntry[]
): ComboSet => {
  const broths = dishes
    .filter((d) => d.category === 'Nước lẩu')
    .map((d) => ({
      name: d.name,
      tag: d.description || '',
      imageUrl: d.imageUrl,
    }));

  const meats = dishes
    .filter((d) => d.category === 'Món thịt')
    .map((d) => ({
      name: d.name,
      category: d.description || '',
      imageUrl: d.imageUrl,
      highlight: d.highlight,
    }));

  const veggiesAndMushrooms = dishes
    .filter((d) => d.category === 'Rau, nấm, đồ chay')
    .map((d) => d.name);

  const meatballs = dishes
    .filter((d) => d.category === 'Đồ viên')
    .map((d) => d.name);

  const appetizers = dishes
    .filter((d) => d.category === 'Món khai vị')
    .map((d) => ({
      name: d.name,
      category: d.description || '',
      imageUrl: d.imageUrl,
      highlight: d.highlight,
    }));

  const panchan = dishes
    .filter((d) => d.category === 'Panchan')
    .map((d) => d.name);

  const sauces = dishes
    .filter((d) => d.category === 'Nước chấm')
    .map((d) => d.name);

  const specialItems = dishes
    .filter((d) => d.category === 'Món đặc biệt')
    .map((d) => ({
      name: d.name,
      imageUrl: d.imageUrl,
      category: d.description || '',
      highlight: d.highlight,
    }));

  const fruits = dishes
    .filter((d) => d.category === 'Hoa quả')
    .map((d) => d.name);

  const drinks = dishes
    .filter((d) => d.category === 'Đồ uống')
    .map((d) => d.name);

  const desserts = dishes
    .filter((d) => d.category === 'Tráng miệng')
    .map((d) => d.name);

  // Compute highlight items across all categories based on dishes marked highlight
  const explicitHighlights = dishes
    .filter((d) => d.highlight)
    .map((d) => d.name);

  const highlights = (
    explicitHighlights.length > 0
      ? explicitHighlights
      : dishes.map((d) => d.name).slice(0, 5)
  ).filter((v, i, a) => a.indexOf(v) === i);

  const details = dishes.map((d) => d.name).slice(0, 8);

  const id = originalSet?.id || `set-${Date.now()}`;

  return {
    id,
    name: form.name.trim(),
    adultPrice: Number(form.adultPrice) || 0,
    childPrice: Number(form.childPrice) || 0,
    description: form.description.trim(),
    imageUrl: form.imageUrl.trim() || PRESET_SET_IMAGES[0].url,
    isSelling: form.isSelling,
    badge: form.badge,
    badgeNote: form.badgeNote.trim() || undefined,
    type: form.type,
    broths,
    meats,
    veggiesAndMushrooms,
    meatballs,
    appetizers,
    panchan,
    sauces,
    specialSection:
      specialItems.length > 0
        ? {
            title: originalSet?.specialSection?.title || 'MÓN ĐẶC BIỆT',
            note:
              originalSet?.specialSection?.note ||
              'Nhóm món hảo hạng phục vụ kèm set',
            items: specialItems,
          }
        : undefined,
    drinksAndDesserts:
      drinks.length > 0 || fruits.length > 0 || desserts.length > 0
        ? {
            drinks,
            fruits,
            desserts,
            iceCream: '',
          }
        : undefined,
    dishEntries: dishes.map((d) => ({ ...d })),
    highlightItems: highlights,
    details,
    iconType: form.type === 'Kết hợp' ? 'combo' : 'hotpot',
  };
};

export const SetEditorModal: React.FC<SetEditorModalProps> = ({
  isOpen,
  onClose,
  initialSet,
  isCreatingNew = false,
  canEditPrices = false,
  currentUserRole = 'manager',
  onSave,
  formatVND,
}) => {
  const { masterDishes, addMasterDish, updateMasterDish, saveSet, uploadImage } = useApp();
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [isSavingSet, setIsSavingSet] = useState(false);

  // Main form fields
  const [formName, setFormName] = useState('');
  const [formAdultPrice, setFormAdultPrice] = useState<number>(149000);
  const [formChildPrice, setFormChildPrice] = useState<number>(60000);
  const [formDescription, setFormDescription] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formIsSelling, setFormIsSelling] = useState(true);
  const [formBadge, setFormBadge] = useState<
    'TIÊU CHUẨN' | 'PHỔ BIẾN' | 'NÂNG CẤP' | 'CAO CẤP'
  >('TIÊU CHUẨN');
  const [formBadgeNote, setFormBadgeNote] = useState('');
  const [formType, setFormType] = useState<SetType>('Lẩu');

  // Dishes in current Set
  const [dishes, setDishes] = useState<SetDishEntry[]>([]);
  const [initialDishesSnapshot, setInitialDishesSnapshot] = useState<SetDishEntry[]>([]);
  const initializedKeyRef = useRef<string | null>(null);

  // Navigation tab inside modal: 'basic' | 'dishes' | 'preview'
  const [activeTab, setActiveTab] = useState<'basic' | 'dishes' | 'preview'>('basic');
  const [filterCategory, setFilterCategory] = useState<string>('all');

  // Sub-modal 1A: "+ Thêm món" by Category (select one or multiple dishes from system catalog)
  const [addCategoryModalOpen, setAddCategoryModalOpen] = useState(false);
  const [addTargetCategory, setAddTargetCategory] = useState<SetDishCategory>('Nước lẩu');
  const [selectedMasterDishNames, setSelectedMasterDishNames] = useState<Record<string, boolean>>({});
  const [addDishSearchQuery, setAddDishSearchQuery] = useState('');
  const [showCreateNewDishForm, setShowCreateNewDishForm] = useState(false);
  const [newCatalogDishName, setNewCatalogDishName] = useState('');
  const [newCatalogDishDesc, setNewCatalogDishDesc] = useState('');
  const [newCatalogDishError, setNewCatalogDishError] = useState<string | null>(null);

  // Sub-modal 1B: "Chỉnh sửa món" (no image, no order)
  const [editDishModalOpen, setEditDishModalOpen] = useState(false);
  const [editingDish, setEditingDish] = useState<SetDishEntry | null>(null);
  const [dishFormName, setDishFormName] = useState('');
  const [dishFormCategory, setDishFormCategory] = useState<SetDishCategory>('Món thịt');
  const [dishFormDescription, setDishFormDescription] = useState('');
  const [dishFormHighlight, setDishFormHighlight] = useState(false);

  // Sub-modal 2: Delete Confirmation
  const [dishToDelete, setDishToDelete] = useState<SetDishEntry | null>(null);

  // Sub-modal 3: Save Confirmation with Diffs
  const [saveConfirmationOpen, setSaveConfirmationOpen] = useState(false);

  // Sub-modal 4: Confirm Set Status Change inside Editor
  const [pendingStatusChange, setPendingStatusChange] = useState<boolean | null>(null);

  // Set cover image upload input ref
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sync initial state ONLY when modal transitions to open for a set
  useEffect(() => {
    if (!isOpen) {
      initializedKeyRef.current = null;
      return;
    }

    const targetKey = isCreatingNew ? '__create_new__' : initialSet?.id || '__edit__';
    if (initializedKeyRef.current === targetKey) {
      return;
    }
    initializedKeyRef.current = targetKey;

    if (initialSet && !isCreatingNew) {
      setFormName(initialSet.name);
      setFormAdultPrice(initialSet.adultPrice);
      setFormChildPrice(
        initialSet.childPrice || Math.round(initialSet.adultPrice * 0.4)
      );
      setFormDescription(initialSet.description);
      setFormImageUrl(initialSet.imageUrl);
      setFormIsSelling(initialSet.isSelling !== false);
      setFormBadge(initialSet.badge || 'TIÊU CHUẨN');
      setFormBadgeNote(initialSet.badgeNote || '');
      setFormType(initialSet.type === 'Kết hợp' ? 'Kết hợp' : 'Lẩu');
      const extracted = extractDishesFromSet(initialSet, masterDishes);
      setDishes(extracted);
      setInitialDishesSnapshot(extracted);
    } else {
      // Creating new set
      setFormName('BUFFET LẨU MỚI');
      setFormAdultPrice(189000);
      setFormChildPrice(75000);
      setFormDescription(
        'Gói buffet lẩu hảo hạng với đa dạng thịt bò tươi, đồ viên và 14 loại rau nấm.'
      );
      setFormImageUrl(PRESET_SET_IMAGES[1].url);
      setFormIsSelling(true);
      setFormBadge('PHỔ BIẾN');
      setFormBadgeNote('');
      setFormType('Lẩu');
      const defaultNewDishes: SetDishEntry[] = [
        { id: 'new-1', name: 'Lẩu Mala', category: 'Nước lẩu', description: 'Cay nồng tê cay' },
        { id: 'new-2', name: 'Lẩu Kim Chi', category: 'Nước lẩu', description: 'Chua cay thanh ngọt' },
        { id: 'new-3', name: 'Lẩu Thái', category: 'Nước lẩu', description: 'Chua cay cốt dừa' },
        { id: 'new-4', name: 'Thịt mềm ướp sữa', category: 'Món thịt', description: 'Đặc trưng', highlight: true },
        { id: 'new-5', name: 'Ba chỉ ướp dầu ớt', category: 'Món thịt', description: 'Cay đậm đà', highlight: true },
        { id: 'new-6', name: 'Cải thảo', category: 'Rau, nấm, đồ chay', description: '' },
        { id: 'new-7', name: 'Nấm kim châm', category: 'Rau, nấm, đồ chay', description: '' },
        { id: 'new-8', name: 'Sủi cảo nhân tôm', category: 'Đồ viên', description: '' },
        { id: 'new-9', name: 'Đậu hũ phô mai', category: 'Đồ viên', description: '' },
      ];
      setDishes(defaultNewDishes);
      setInitialDishesSnapshot(defaultNewDishes);
    }
    setActiveTab('basic');
    setFilterCategory('all');
  }, [isOpen, initialSet, isCreatingNew, masterDishes]);

  // Automatically sync dish categories whenever masterDishes changes (Requirement 6)
  useEffect(() => {
    if (!isOpen) return;
    setDishes((prev) =>
      prev.map((d) => {
        const matched = masterDishes.find(
          (m) => m.name.toLowerCase().trim() === d.name.toLowerCase().trim()
        );
        if (matched && matched.category !== d.category) {
          return {
            ...d,
            category: matched.category,
          };
        }
        return d;
      })
    );
  }, [masterDishes, isOpen]);

  // Real-time reconstructed set preview
  const previewSet = useMemo(() => {
    return buildComboSetFromEditor(
      initialSet,
      {
        name: formName,
        adultPrice: formAdultPrice,
        childPrice: formChildPrice,
        description: formDescription,
        imageUrl: formImageUrl,
        isSelling: formIsSelling,
        badge: formBadge,
        badgeNote: formBadgeNote,
        type: formType,
      },
      dishes
    );
  }, [
    initialSet,
    formName,
    formAdultPrice,
    formChildPrice,
    formDescription,
    formImageUrl,
    formIsSelling,
    formBadge,
    formBadgeNote,
    formType,
    dishes,
  ]);

  // Calculate detected diffs for confirmation modal
  const detectedDiffs = useMemo(() => {
    if (!initialSet || isCreatingNew) {
      return {
        isNew: true,
        priceChanged: false,
        nameChanged: true,
        statusChanged: false,
        imageChanged: false,
        descChanged: false,
        addedDishes: dishes,
        removedDishes: [],
      };
    }

    const priceChanged =
      canEditPrices &&
      (initialSet.adultPrice !== formAdultPrice ||
        (initialSet.childPrice || 0) !== formChildPrice);

    const nameChanged = initialSet.name !== formName.trim();
    const statusChanged = (initialSet.isSelling !== false) !== formIsSelling;
    const imageChanged = initialSet.imageUrl !== formImageUrl;
    const descChanged = initialSet.description !== formDescription.trim();

    const originalDishes = initialDishesSnapshot;
    const originalNames = new Set(
      originalDishes.map((d) => d.name.toLowerCase().trim())
    );
    const currentNames = new Set(dishes.map((d) => d.name.toLowerCase().trim()));

    const addedDishes = dishes.filter(
      (d) => !originalNames.has(d.name.toLowerCase().trim())
    );
    const removedDishes = originalDishes.filter(
      (d) => !currentNames.has(d.name.toLowerCase().trim())
    );

    return {
      isNew: false,
      priceChanged,
      oldPrice: initialSet.adultPrice,
      newPrice: formAdultPrice,
      oldChildPrice:
        initialSet.childPrice || Math.round(initialSet.adultPrice * 0.4),
      newChildPrice: formChildPrice,
      nameChanged,
      oldName: initialSet.name,
      newName: formName,
      statusChanged,
      oldStatus: initialSet.isSelling !== false ? 'Đang bán' : 'Ngừng bán',
      newStatus: formIsSelling ? 'Đang bán' : 'Ngừng bán',
      imageChanged,
      descChanged,
      addedDishes,
      removedDishes,
    };
  }, [
    initialSet,
    isCreatingNew,
    canEditPrices,
    formAdultPrice,
    formChildPrice,
    formName,
    formIsSelling,
    formImageUrl,
    formDescription,
    dishes,
    initialDishesSnapshot,
  ]);

  // Dishes in masterDishes belonging to addTargetCategory
  const categoryCatalogDishes = useMemo(() => {
    const q = addDishSearchQuery.toLowerCase().trim();
    return masterDishes.filter((m) => {
      if (m.category !== addTargetCategory) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.description && m.description.toLowerCase().includes(q))
      );
    });
  }, [masterDishes, addTargetCategory, addDishSearchQuery]);

  if (!isOpen) return null;

  // Enforce access control: Only Chủ chuỗi can add new sets
  if (isCreatingNew && currentUserRole !== 'owner') {
    return (
      <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-red-200 text-center space-y-4 animate-in zoom-in-95">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto border border-red-200">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="text-base font-extrabold text-[#1F2937]">
            Từ chối quyền truy cập
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Bạn không có quyền thêm Set ăn mới. Chỉ Chủ chuỗi mới có quyền thực hiện thao tác này.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    );
  }

  // Handle Image Upload for Set Banner (persist immediately to backend storage /uploads/...)
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const dataUrl = event.target?.result as string | undefined;
        if (!dataUrl) return;
        // Show preview immediately while uploading to persistent server storage
        setFormImageUrl(dataUrl);
        setIsUploadingImage(true);
        try {
          const uploadedUrl = await uploadImage(dataUrl);
          setFormImageUrl(uploadedUrl);
        } catch (_err) {
          // Keep dataUrl and let handleFinalSave retry uploading
        } finally {
          setIsUploadingImage(false);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  // Requirement 5: Open "+ Thêm món" modal for a specific category
  const handleOpenAddDishByCategory = (category: SetDishCategory) => {
    setAddTargetCategory(category);
    setSelectedMasterDishNames({});
    setAddDishSearchQuery('');
    setShowCreateNewDishForm(false);
    setNewCatalogDishName('');
    setNewCatalogDishDesc('');
    setAddCategoryModalOpen(true);
  };

  // Toggle selection of a dish in the category picker modal
  const handleToggleSelectMasterDish = (dishName: string) => {
    const key = dishName.toLowerCase().trim();
    setSelectedMasterDishNames((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Create a brand new dish in the system catalog for this category & select it (Owner only)
  const handleCreateAndSelectNewCatalogDish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatalogDishName.trim()) return;
    setNewCatalogDishError(null);
    try {
      const created = await addMasterDish({
        name: newCatalogDishName.trim(),
        category: addTargetCategory,
        description: newCatalogDishDesc.trim() || undefined,
      });
      const key = created.name.toLowerCase().trim();
      setSelectedMasterDishNames((prev) => ({
        ...prev,
        [key]: true,
      }));
      setNewCatalogDishName('');
      setNewCatalogDishDesc('');
      setShowCreateNewDishForm(false);
    } catch (err: any) {
      setNewCatalogDishError(err?.message || 'Không thể thêm món mới.');
    }
  };

  // Helper to immediately persist updated dishes to existing set in AppContext
  const syncDishesToSetInBackground = (nextDishes: SetDishEntry[]) => {
    if (isCreatingNew || !initialSet) return;
    try {
      const finalAdultPrice = canEditPrices
        ? formAdultPrice
        : (initialSet.adultPrice ?? formAdultPrice);
      const finalChildPrice = canEditPrices
        ? formChildPrice
        : (initialSet.childPrice ?? formChildPrice);
      const finalIsSelling =
        currentUserRole === 'owner'
          ? formIsSelling
          : (initialSet.isSelling !== false);

      const updatedSet = buildComboSetFromEditor(
        initialSet,
        {
          name: formName || initialSet.name,
          adultPrice: finalAdultPrice,
          childPrice: finalChildPrice,
          description: formDescription,
          imageUrl: formImageUrl,
          isSelling: finalIsSelling,
          badge: formBadge,
          badgeNote: formBadgeNote,
          type: formType,
        },
        nextDishes
      );
      saveSet(updatedSet);
    } catch (e) {}
  };

  // Confirm adding all selected dishes from the category modal into the Set
  const handleConfirmAddSelectedDishes = () => {
    const existingNames = new Set(
      dishes.map((d) => d.name.toLowerCase().trim())
    );

    const dishesToAdd: SetDishEntry[] = [];
    masterDishes
      .filter((m) => m.category === addTargetCategory)
      .forEach((m) => {
        const key = m.name.toLowerCase().trim();
        if (selectedMasterDishNames[key] && !existingNames.has(key)) {
          dishesToAdd.push({
            id: `dish-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            name: m.name,
            category: m.category,
            description: m.description || '',
            imageUrl: m.imageUrl,
            highlight: m.highlight,
          });
        }
      });

    if (dishesToAdd.length > 0) {
      const nextDishes = [...dishes, ...dishesToAdd];
      setDishes(nextDishes);
      syncDishesToSetInBackground(nextDishes);
    }
    setAddCategoryModalOpen(false);
  };

  // Open Dish Edit Modal (Requirement 4 & 6)
  const handleOpenEditDish = (dish: SetDishEntry) => {
    setEditingDish(dish);
    setDishFormName(dish.name);
    setDishFormCategory(dish.category);
    setDishFormDescription(dish.description || '');
    setDishFormHighlight(!!dish.highlight);
    setEditDishModalOpen(true);
  };

  // Save Edited Dish (updates both current Set and shared system catalog per Requirement 6)
  const handleSaveEditedDish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDish || !dishFormName.trim()) return;

    const updatedEntry: SetDishEntry = {
      ...editingDish,
      name: dishFormName.trim(),
      category: dishFormCategory,
      description: dishFormDescription.trim(),
      highlight: dishFormHighlight,
    };

    const nextDishes = dishes.map((d) =>
      d.id === editingDish.id ? updatedEntry : d
    );

    // Update in current Set
    setDishes(nextDishes);

    // Sync category & info with shared system catalog so all sets reflect the category
    updateMasterDish(updatedEntry, editingDish.name).catch(() => {});

    // Immediately persist updated dishes to the current Set
    syncDishesToSetInBackground(nextDishes);

    setEditDishModalOpen(false);
    setEditingDish(null);
  };

  // Confirm delete dish from current Set ONLY (Requirement 7)
  const handleConfirmDeleteDish = () => {
    if (!dishToDelete) return;
    const nextDishes = dishes.filter((d) => d.id !== dishToDelete.id);
    setDishes(nextDishes);
    syncDishesToSetInBackground(nextDishes);
    setDishToDelete(null);
  };

  // Final confirmation to save set (await persistent backend storage before closing)
  const handleFinalSave = async () => {
    if (isCreatingNew && currentUserRole !== 'owner') {
      return;
    }
    if (isSavingSet) return;

    setIsSavingSet(true);
    try {
      let persistedImageUrl = formImageUrl;
      if (persistedImageUrl && persistedImageUrl.startsWith('data:image/')) {
        persistedImageUrl = await uploadImage(persistedImageUrl);
        setFormImageUrl(persistedImageUrl);
      }

      // If not allowed to edit prices (e.g. Quản lý), strictly preserve original set prices & status
      const finalAdultPrice = canEditPrices
        ? formAdultPrice
        : (initialSet?.adultPrice ?? formAdultPrice);
      const finalChildPrice = canEditPrices
        ? formChildPrice
        : (initialSet?.childPrice ?? formChildPrice);
      const finalIsSelling =
        currentUserRole === 'owner'
          ? formIsSelling
          : (initialSet ? initialSet.isSelling !== false : true);

      const finalSet = buildComboSetFromEditor(
        initialSet,
        {
          name: formName,
          adultPrice: finalAdultPrice,
          childPrice: finalChildPrice,
          description: formDescription,
          imageUrl: persistedImageUrl,
          isSelling: finalIsSelling,
          badge: formBadge,
          badgeNote: formBadgeNote,
          type: formType,
        },
        dishes
      );

      await onSave(finalSet);
      setSaveConfirmationOpen(false);
      onClose();
    } catch (_err) {
      // Error is handled by onSave / context toast
    } finally {
      setIsSavingSet(false);
    }
  };

  const existingDishNameSet = new Set(
    dishes.map((d) => d.name.toLowerCase().trim())
  );

  const selectedAddCount = Object.entries(selectedMasterDishNames).filter(
    ([key, val]) => val && !existingDishNameSet.has(key)
  ).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl w-full max-w-6xl max-h-[95vh] flex flex-col shadow-2xl border border-[#E8DED5] overflow-hidden">
        {/* Top Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#FFF9F3] via-white to-[#FFF1E7] border-b border-[#E8DED5] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/20 flex items-center justify-center shadow-xs">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#1F2937] tracking-tight leading-tight">
                {isCreatingNew
                  ? 'Tạo mới Set ăn Buffet'
                  : `Chỉnh sửa: ${formName || 'Set ăn'}`}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSavingSet || isUploadingImage}
              onClick={handleFinalSave}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span className="hidden sm:inline">
                {isSavingSet ? 'Đang lưu...' : 'Lưu thay đổi'}
              </span>
              <span className="sm:hidden">{isSavingSet ? 'Đang lưu...' : 'Lưu'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-[#6B7280] hover:text-[#1F2937] hover:bg-[#FFF1E7] rounded-xl transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs Bar */}
        <div className="px-4 sm:px-6 py-2.5 bg-white border-b border-[#E8DED5] flex items-center justify-between gap-3 shrink-0 overflow-x-auto">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('basic')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                activeTab === 'basic'
                  ? 'bg-[#F36C21] text-white shadow-2xs'
                  : 'bg-[#FFF9F3] text-[#4B5563] hover:bg-[#FFF1E7]'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>1. Thông tin cơ bản & Ảnh</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('dishes')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 ${
                activeTab === 'dishes'
                  ? 'bg-[#F36C21] text-white shadow-2xs'
                  : 'bg-[#FFF9F3] text-[#4B5563] hover:bg-[#FFF1E7]'
              }`}
            >
              <UtensilsCrossed className="w-3.5 h-3.5" />
              <span>2. Nội dung set</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-white/20 font-extrabold">
                {dishes.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('preview')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-2 lg:hidden ${
                activeTab === 'preview'
                  ? 'bg-[#F36C21] text-white shadow-2xs'
                  : 'bg-[#FFF9F3] text-[#4B5563] hover:bg-[#FFF1E7]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>3. Xem trước</span>
            </button>
          </div>
        </div>

        {/* Modal Main Body: 2 Columns on Large Screens */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Form Editor (7 cols on lg) */}
          <div
            className={`${
              activeTab === 'preview' ? 'hidden lg:block' : 'block'
            } lg:col-span-7 xl:col-span-7 space-y-6`}
          >
            {/* TAB 1: THÔNG TIN CƠ BẢN */}
            {activeTab === 'basic' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                {/* Basic Info Card */}
                <div className="bg-[#FFF9F3]/60 p-5 rounded-2xl border border-[#E8DED5] space-y-4">
                  <h3 className="text-sm font-extrabold text-[#1F2937] flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#E85B0C]" />
                    <span>Thông tin nhận diện & Định giá</span>
                  </h3>

                  {/* Tên set */}
                  <div>
                    <label className="block text-xs font-bold text-[#1F2937] mb-1">
                      Tên gói buffet *
                    </label>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="Ví dụ: BUFFET 149K/NGƯỜI"
                      className="w-full h-11 px-3.5 bg-white border border-[#E8DED5] rounded-xl text-sm font-bold text-[#1F2937] focus:ring-2 focus:ring-[#F36C21] focus:outline-none"
                    />
                  </div>

                  {/* Giá người lớn & Giá trẻ em - Phân quyền theo vai trò */}
                  {canEditPrices ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-[#1F2937] mb-1">
                          Giá người lớn (VNĐ) *
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            required
                            min={0}
                            step={1000}
                            value={formAdultPrice}
                            onChange={(e) => {
                              const val = Number(e.target.value);
                              setFormAdultPrice(val);
                              if (
                                !formChildPrice ||
                                formChildPrice === Math.round(formAdultPrice * 0.4)
                              ) {
                                setFormChildPrice(Math.round(val * 0.4));
                              }
                            }}
                            className="w-full h-11 px-3.5 pr-14 bg-white border border-[#E8DED5] rounded-xl text-sm font-extrabold text-[#E85B0C] focus:ring-2 focus:ring-[#F36C21] focus:outline-none tabular-nums"
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#6B7280]">
                            đ / người
                          </span>
                        </div>
                        <p className="text-[11px] text-[#6B7280] mt-1">
                          Hiển thị: <strong>{formatVND(formAdultPrice)}</strong>
                        </p>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[#1F2937] mb-1">
                          Giá trẻ em (1m – 1.4m)
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            min={0}
                            step={1000}
                            value={formChildPrice}
                            onChange={(e) => setFormChildPrice(Number(e.target.value))}
                            className="w-full h-11 px-3.5 pr-14 bg-white border border-[#E8DED5] rounded-xl text-sm font-extrabold text-amber-700 focus:ring-2 focus:ring-[#F36C21] focus:outline-none tabular-nums"
                          />
                          <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#6B7280]">
                            đ / trẻ
                          </span>
                        </div>
                        <p className="text-[11px] text-[#6B7280] mt-1">
                          Khoảng 40% giá người lớn ({formatVND(formChildPrice)})
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-bold text-[#1F2937] flex items-center gap-1.5">
                            <span>Giá người lớn (VNĐ)</span>
                            <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                          </label>
                        </div>
                        <input
                          type="text"
                          readOnly
                          disabled
                          value={formatVND(formAdultPrice)}
                          className="w-full h-11 px-3.5 bg-slate-100 border border-slate-200 rounded-xl text-sm font-extrabold text-slate-600 cursor-not-allowed tabular-nums select-none"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-xs font-bold text-[#1F2937] flex items-center gap-1.5">
                            <span>Giá trẻ em (1m – 1.4m)</span>
                            <Lock className="w-3 h-3 text-slate-400 shrink-0" />
                          </label>
                        </div>
                        <input
                          type="text"
                          readOnly
                          disabled
                          value={formatVND(formChildPrice)}
                          className="w-full h-11 px-3.5 bg-slate-100 border border-slate-200 rounded-xl text-sm font-extrabold text-slate-600 cursor-not-allowed tabular-nums select-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* Badge & Type */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-[#1F2937] mb-1">
                        Huy hiệu hiển thị
                      </label>
                      <select
                        value={formBadge}
                        onChange={(e) => setFormBadge(e.target.value as any)}
                        className="w-full h-11 px-3 bg-white border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] focus:ring-2 focus:ring-[#F36C21] focus:outline-none"
                      >
                        <option value="TIÊU CHUẨN">TIÊU CHUẨN</option>
                        <option value="PHỔ BIẾN">PHỔ BIẾN</option>
                        <option value="NÂNG CẤP">NÂNG CẤP</option>
                        <option value="CAO CẤP">CAO CẤP</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[#1F2937] mb-1">
                        Phân loại hình thức
                      </label>
                      <select
                        value={formType}
                        onChange={(e) => setFormType(e.target.value as SetType)}
                        className="w-full h-11 px-3 bg-white border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] focus:ring-2 focus:ring-[#F36C21] focus:outline-none"
                      >
                        <option value="Lẩu">Lẩu</option>
                        <option value="Kết hợp">Kết hợp (Lẩu & Line)</option>
                      </select>
                    </div>
                  </div>

                  {/* Badge Note */}
                  <div>
                    <label className="block text-xs font-bold text-[#1F2937] mb-1">
                      Ghi chú nổi bật (Badge note)
                    </label>
                    <input
                      type="text"
                      value={formBadgeNote}
                      onChange={(e) => setFormBadgeNote(e.target.value)}
                      placeholder="Ví dụ: Nâng cấp thịt tươi hảo hạng"
                      className="w-full h-10 px-3 bg-white border border-[#E8DED5] rounded-xl text-xs text-[#1F2937] focus:ring-2 focus:ring-[#F36C21] focus:outline-none"
                    />
                  </div>

                  {/* Trạng thái bán: Đang bán vs Ngừng bán */}
                  <div className="pt-3 border-t border-[#E8DED5] space-y-2">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <span className="block text-xs font-bold text-[#1F2937]">
                          Trạng thái kinh doanh set
                        </span>
                      </div>

                      {currentUserRole === 'owner' ? (
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (!formIsSelling) {
                                setPendingStatusChange(true);
                              }
                            }}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                              formIsSelling
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-white border border-[#E8DED5] text-[#4B5563] hover:bg-slate-50'
                            }`}
                          >
                            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                            <span>Đang bán</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (formIsSelling) {
                                setPendingStatusChange(false);
                              }
                            }}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                              !formIsSelling
                                ? 'bg-slate-800 text-white shadow-xs'
                                : 'bg-white border border-[#E8DED5] text-[#4B5563] hover:bg-slate-50'
                            }`}
                          >
                            <span>Ngừng bán</span>
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 select-none ${
                              formIsSelling
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                formIsSelling ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                            <span>{formIsSelling ? 'Đang bán' : 'Ngừng bán'}</span>
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Section Ảnh Set */}
                <div className="bg-[#FFF9F3]/60 p-5 rounded-2xl border border-[#E8DED5] space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-[#1F2937] flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-[#E85B0C]" />
                      <span>Ảnh đại diện của set</span>
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                    <div className="sm:col-span-5 h-36 rounded-2xl overflow-hidden border border-[#E8DED5] bg-slate-900 relative shadow-xs group">
                      <img
                        src={formImageUrl || PRESET_SET_IMAGES[0].url}
                        alt="Ảnh set preview"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
                      <span className="absolute bottom-2 left-2 text-[10px] text-white/90 font-bold bg-black/40 px-2 py-0.5 rounded-md backdrop-blur-xs">
                        Ảnh hiện tại
                      </span>
                    </div>

                    <div className="sm:col-span-7 space-y-3">
                      <input
                        type="file"
                        accept="image/*"
                        ref={fileInputRef}
                        onChange={handleImageFileChange}
                        className="hidden"
                      />

                      <div>
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#FFF1E7] hover:bg-[#F36C21] text-[#E85B0C] hover:text-white border border-[#F36C21]/30 hover:border-transparent text-xs font-bold rounded-xl transition-all cursor-pointer shadow-2xs"
                        >
                          <Upload className="w-4 h-4" />
                          <span>Tải ảnh từ máy</span>
                        </button>
                      </div>

                      <p className="text-[11px] text-[#6B7280]">
                        Hỗ trợ định dạng hình ảnh JPG, PNG, WEBP. Ảnh sau khi chọn sẽ cập nhật ngay lập tức.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Section Mô tả */}
                <div className="bg-[#FFF9F3]/60 p-5 rounded-2xl border border-[#E8DED5] space-y-2">
                  <label className="block text-xs font-bold text-[#1F2937]">
                    Mô tả chi tiết gói buffet
                  </label>
                  <textarea
                    rows={4}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Nhập mô tả các điểm đặc sắc của gói buffet..."
                    className="w-full p-3 bg-white border border-[#E8DED5] rounded-xl text-xs text-[#1F2937] focus:ring-2 focus:ring-[#F36C21] focus:outline-none leading-relaxed"
                  />
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 2: NỘI DUNG SET (Tự động nhóm theo phân loại, bỏ ảnh/thứ tự) */}
            {/* ============================================================== */}
            {activeTab === 'dishes' && (
              <div className="space-y-5 animate-in fade-in duration-150">
                {/* Header Summary */}
                <div className="bg-[#FFF9F3]/60 p-4 rounded-2xl border border-[#E8DED5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#1F2937]">
                      2. Nội dung set ({dishes.length} món)
                    </h3>
                    <p className="text-xs text-[#6B7280]">
                      Các món trong Set được tự động nhóm theo phân loại món ăn dùng chung của hệ thống
                    </p>
                  </div>
                </div>

                {/* Category Filter Pills */}
                <div className="flex gap-1.5 overflow-x-auto pb-1.5">
                  <button
                    type="button"
                    onClick={() => setFilterCategory('all')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                      filterCategory === 'all'
                        ? 'bg-[#1F2937] text-white'
                        : 'bg-white border border-[#E8DED5] text-[#4B5563] hover:bg-slate-50'
                    }`}
                  >
                    Tất cả ({dishes.length})
                  </button>

                  {ALL_DISH_CATEGORIES.map((cat) => {
                    const count = dishes.filter((d) => d.category === cat).length;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setFilterCategory(cat)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                          filterCategory === cat
                            ? 'bg-[#F36C21] text-white shadow-2xs'
                            : 'bg-white border border-[#E8DED5] text-[#4B5563] hover:bg-slate-50'
                        }`}
                      >
                        <span>{cat}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                            filterCategory === cat
                              ? 'bg-white/25 text-white'
                              : 'bg-[#FFF1E7] text-[#E85B0C]'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Dish List Automatically Grouped by Category (Requirements 1, 2, 3, 4, 5, 6, 7) */}
                {ALL_DISH_CATEGORIES.map((cat) => {
                  if (filterCategory !== 'all' && filterCategory !== cat) return null;
                  const catDishes = dishes.filter((d) => d.category === cat);

                  return (
                    <div
                      key={cat}
                      className="bg-white rounded-2xl border border-[#E8DED5] p-4 space-y-3 shadow-2xs"
                    >
                      {/* Group Header */}
                      <div className="flex items-center justify-between pb-2.5 border-b border-[#E8DED5]">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-[#1F2937] uppercase tracking-wide">
                            {cat}
                          </span>
                          <span className="text-xs text-[#6B7280] font-semibold">
                            ({catDishes.length} món)
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleOpenAddDishByCategory(cat)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#E85B0C] hover:text-white bg-[#FFF1E7] hover:bg-[#F36C21] border border-[#F36C21]/25 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Thêm món</span>
                        </button>
                      </div>

                      {/* Group Dish Rows (No image, no order number, no up/down arrows, no drag & drop) */}
                      {catDishes.length === 0 ? (
                        <div className="p-4 text-center text-xs text-[#6B7280] bg-[#FFF9F3]/60 rounded-xl border border-dashed border-[#E8DED5]">
                          Chưa có món nào trong phân loại <strong>{cat}</strong>.
                          <button
                            type="button"
                            onClick={() => handleOpenAddDishByCategory(cat)}
                            className="ml-2 text-[#E85B0C] underline font-bold cursor-pointer"
                          >
                            + Thêm món
                          </button>
                        </div>
                      ) : (
                        <div className="divide-y divide-[#E8DED5]/70">
                          {catDishes.map((dish) => (
                            <div
                              key={dish.id}
                              className="flex items-center justify-between gap-3 py-2.5 px-3 hover:bg-[#FFF9F3] rounded-lg transition-colors"
                            >
                              {/* Left: Dish Name + Short Description if any */}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-xs font-bold text-[#1F2937]">
                                    {dish.name}
                                  </span>
                                  {dish.highlight && (
                                    <span className="text-[10px] font-bold text-[#E85B0C] bg-[#FFF1E7] px-1.5 py-0.2 rounded border border-[#F36C21]/20">
                                      Nổi bật
                                    </span>
                                  )}
                                </div>
                                {dish.description && (
                                  <p className="text-[11px] text-[#6B7280] truncate mt-0.5">
                                    {dish.description}
                                  </p>
                                )}
                              </div>

                              {/* Right: Only [Chỉnh sửa] and [Xóa] */}
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditDish(dish)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#4B5563] hover:text-[#E85B0C] hover:bg-[#FFF1E7] rounded-lg border border-transparent hover:border-[#F36C21]/20 transition-colors cursor-pointer"
                                  title="Chỉnh sửa món"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Chỉnh sửa</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => setDishToDelete(dish)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#6B7280] hover:text-red-600 hover:bg-red-50 rounded-lg border border-transparent hover:border-red-200 transition-colors cursor-pointer"
                                  title="Xóa món khỏi Set"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span className="hidden sm:inline">Xóa</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Column: Real-time Preview (5 cols on lg, sticky) */}
          <div
            className={`${
              activeTab === 'preview' ? 'block' : 'hidden lg:block'
            } lg:col-span-5 xl:col-span-5 space-y-4 lg:sticky lg:top-0`}
          >
            <div className="bg-[#FFF9F3]/60 p-4 rounded-2xl border border-[#E8DED5]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-extrabold text-[#1F2937] flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-[#F36C21]" />
                  <span>Xem trước Set ăn thực tế</span>
                </span>
              </div>

              {/* Set Card Preview */}
              <div className="bg-white rounded-2xl border border-[#E8DED5] overflow-hidden shadow-xs space-y-3">
                {/* Hero Banner */}
                <div className="relative h-44 w-full overflow-hidden bg-slate-900">
                  <img
                    src={previewSet.imageUrl}
                    alt={previewSet.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none" />

                  {/* Badge */}
                  <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold text-white bg-[#F36C21] shadow-xs">
                    {previewSet.badge}
                  </span>

                  {/* Status */}
                  <span
                    className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold shadow-xs flex items-center gap-1 ${
                      previewSet.isSelling
                        ? 'bg-white/95 text-[#E85B0C]'
                        : 'bg-slate-800 text-white'
                    }`}
                  >
                    {previewSet.isSelling ? (
                      <>
                        <span className="w-1.5 h-1.5 rounded-full bg-[#F36C21] animate-pulse" />
                        Đang bán
                      </>
                    ) : (
                      '○ Ngừng bán'
                    )}
                  </span>

                  {/* Broth summary */}
                  <div className="absolute bottom-2.5 left-3 right-3 text-white text-xs font-semibold truncate flex items-center gap-1.5">
                    <Soup className="w-3.5 h-3.5 text-[#F36C21] shrink-0" />
                    <span>
                      {previewSet.broths?.map((b) => b.name).join(' • ') ||
                        'Nước lẩu'}
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-4 space-y-2">
                  <h4 className="text-base font-extrabold text-[#1F2937] leading-snug">
                    {previewSet.name}
                  </h4>

                  {/* Pricing */}
                  <div className="flex items-baseline gap-1 text-[#E85B0C]">
                    <span className="text-xl font-extrabold tabular-nums">
                      {formatVND(previewSet.adultPrice)}
                    </span>
                    <span className="text-xs font-medium text-[#6B7280]">
                      / người lớn
                    </span>
                  </div>

                  <div className="text-xs font-medium text-[#4B5563]">
                    <span className="font-bold text-[#1F2937] tabular-nums">
                      {formatVND(previewSet.childPrice)}
                    </span>
                    <span className="text-[#6B7280]"> / trẻ em (1m–1.4m)</span>
                  </div>

                  {previewSet.badgeNote &&
                    !previewSet.badgeNote.toLowerCase().includes('149k') &&
                    !previewSet.badgeNote
                      .toLowerCase()
                      .includes('thịt tươi nâng cấp') && (
                      <div className="p-2 bg-[#FFF1E7] border border-[#F36C21]/20 rounded-xl text-[11px] font-semibold text-[#E85B0C]">
                        ✨ {previewSet.badgeNote}
                      </div>
                    )}

                  <p className="text-xs text-[#6B7280] line-clamp-2 leading-relaxed pt-1">
                    {previewSet.description}
                  </p>

                  {/* Dish Breakdown summary */}
                  <div className="pt-2 border-t border-[#E8DED5] space-y-1.5">
                    <p className="text-[11px] font-bold text-[#6B7280] uppercase tracking-wider">
                      Thành phần tổng hợp ({dishes.length} món):
                    </p>
                    <div className="grid grid-cols-2 gap-1 text-[11px] text-[#4B5563]">
                      <span>🍲 Nước lẩu: {previewSet.broths?.length || 0}</span>
                      <span>🥩 Món thịt: {previewSet.meats?.length || 0}</span>
                      <span>
                        🥬 Rau, nấm, đồ chay:{' '}
                        {previewSet.veggiesAndMushrooms?.length || 0}
                      </span>
                      <span>🥟 Đồ viên: {previewSet.meatballs?.length || 0}</span>
                      <span>
                        🍟 Món khai vị: {previewSet.appetizers?.length || 0}
                      </span>
                      <span>🥗 Panchan: {previewSet.panchan?.length || 0}</span>
                      <span>🥫 Nước chấm: {previewSet.sauces?.length || 0}</span>
                      <span>
                        🍉 Hoa quả:{' '}
                        {previewSet.drinksAndDesserts?.fruits?.length || 0}
                      </span>
                      <span>
                        🥤 Đồ uống:{' '}
                        {previewSet.drinksAndDesserts?.drinks?.length || 0}
                      </span>
                      <span>
                        🍮 Tráng miệng:{' '}
                        {previewSet.drinksAndDesserts?.desserts?.length || 0}
                      </span>
                      <span>
                        ✨ Món đặc biệt:{' '}
                        {previewSet.specialSection?.items?.length || 0}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer Actions */}
        <div className="p-4 sm:p-5 bg-[#FFF9F3] border-t border-[#E8DED5] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-white border border-[#E8DED5] hover:bg-slate-50 text-[#4B5563] text-xs font-semibold rounded-xl transition-colors cursor-pointer"
          >
            Hủy thao tác
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSavingSet || isUploadingImage}
              onClick={handleFinalSave}
              className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] disabled:opacity-60 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isSavingSet ? 'Đang lưu...' : 'Lưu thay đổi set'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ================================================================== */}
      {/* SUB-MODAL 1A: "+ THÊM MÓN" THEO PHÂN LOẠI (Requirement 5 & 6)       */}
      {/* ================================================================== */}
      {addCategoryModalOpen && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-[#E8DED5] space-y-4 animate-in zoom-in-95 max-h-[90vh] flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#E8DED5] shrink-0">
              <div>
                <h3 className="text-base font-extrabold text-[#1F2937]">
                  Thêm món vào nhóm: {addTargetCategory}
                </h3>
                <p className="text-xs text-[#6B7280] mt-0.5">
                  Chọn một hoặc nhiều món thuộc phân loại "{addTargetCategory}" để thêm vào Set
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddCategoryModalOpen(false)}
                className="text-[#6B7280] hover:text-[#1F2937] p-1 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Search & Create New Dish Toggle */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative flex-1">
                <input
                  type="text"
                  value={addDishSearchQuery}
                  onChange={(e) => setAddDishSearchQuery(e.target.value)}
                  placeholder={`Tìm món trong nhóm ${addTargetCategory}...`}
                  className="w-full h-9 px-3 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs text-[#1F2937] placeholder-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                />
              </div>
              {currentUserRole === 'owner' && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateNewDishForm((v) => !v);
                    setNewCatalogDishError(null);
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-[#FFF1E7] text-[#E85B0C] hover:bg-[#F36C21] hover:text-white border border-[#F36C21]/25 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {showCreateNewDishForm ? 'Đóng tạo mới' : '+ Tạo món mới'}
                </button>
              )}
            </div>

            {/* Optional inline form to add a new dish to the shared catalog (Owner only) */}
            {showCreateNewDishForm && currentUserRole === 'owner' && (
              <form
                onSubmit={handleCreateAndSelectNewCatalogDish}
                className="p-3.5 rounded-2xl bg-[#FFF9F3] border border-[#E8DED5] space-y-2.5 shrink-0"
              >
                <p className="text-xs font-extrabold text-[#1F2937]">
                  Bổ sung món mới vào phân loại "{addTargetCategory}"
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    required
                    value={newCatalogDishName}
                    onChange={(e) => setNewCatalogDishName(e.target.value)}
                    placeholder="Tên món mới *"
                    className="h-9 px-3 bg-white border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                  />
                  <input
                    type="text"
                    value={newCatalogDishDesc}
                    onChange={(e) => setNewCatalogDishDesc(e.target.value)}
                    placeholder="Mô tả ngắn (nếu có)"
                    className="h-9 px-3 bg-white border border-[#E8DED5] rounded-xl text-xs text-[#1F2937] focus:outline-none focus:ring-2 focus:ring-[#F36C21]"
                  />
                </div>
                {newCatalogDishError && (
                  <p className="text-xs font-semibold text-red-600">{newCatalogDishError}</p>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-lg cursor-pointer"
                  >
                    Lưu vào danh mục & Chọn
                  </button>
                </div>
              </form>
            )}

            {/* List of dishes belonging to addTargetCategory */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#E8DED5]/60 border border-[#E8DED5] rounded-2xl bg-[#FFF9F3]/30 max-h-72">
              {categoryCatalogDishes.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#6B7280]">
                  Không tìm thấy món phù hợp trong phân loại "{addTargetCategory}".
                </div>
              ) : (
                categoryCatalogDishes.map((item) => {
                  const key = item.name.toLowerCase().trim();
                  const alreadyInSet = existingDishNameSet.has(key);
                  const isChecked = alreadyInSet || !!selectedMasterDishNames[key];

                  return (
                    <label
                      key={item.id}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs transition-colors ${
                        alreadyInSet
                          ? 'bg-slate-50/80 text-slate-400 cursor-not-allowed'
                          : isChecked
                          ? 'bg-[#FFF1E7]/60 cursor-pointer'
                          : 'hover:bg-white cursor-pointer'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          disabled={alreadyInSet}
                          checked={isChecked}
                          onChange={() => handleToggleSelectMasterDish(item.name)}
                          className="w-4 h-4 text-[#F36C21] focus:ring-[#F36C21] rounded shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <span
                            className={`font-bold block truncate ${
                              alreadyInSet ? 'text-slate-400' : 'text-[#1F2937]'
                            }`}
                          >
                            {item.name}
                          </span>
                          {item.description && (
                            <span className="text-[11px] text-[#6B7280] block truncate">
                              {item.description}
                            </span>
                          )}
                        </div>
                      </div>

                      {alreadyInSet && (
                        <span className="px-2 py-0.5 rounded bg-slate-200/70 text-slate-600 text-[10px] font-semibold shrink-0">
                          Đã có trong Set
                        </span>
                      )}
                    </label>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E8DED5] shrink-0">
              <span className="text-xs font-semibold text-[#6B7280]">
                Đã chọn thêm:{' '}
                <strong className="text-[#E85B0C]">{selectedAddCount} món</strong>
              </span>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAddCategoryModalOpen(false)}
                  className="px-4 py-2 border border-[#E8DED5] text-xs font-semibold rounded-xl text-[#4B5563] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={selectedAddCount === 0}
                  onClick={handleConfirmAddSelectedDishes}
                  className="px-5 py-2 bg-[#F36C21] hover:bg-[#E85B0C] disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Thêm vào Set ({selectedAddCount})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* SUB-MODAL 1B: CHỈNH SỬA MÓN (Không ảnh, không thứ tự - Req 1,2,4,6) */}
      {/* ================================================================== */}
      {editDishModalOpen && editingDish && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#E8DED5] space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between pb-3 border-b border-[#E8DED5]">
              <h3 className="text-base font-extrabold text-[#1F2937]">
                Chỉnh sửa món: {editingDish.name}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditDishModalOpen(false);
                  setEditingDish(null);
                }}
                className="text-[#6B7280] hover:text-[#1F2937] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditedDish} className="space-y-3.5">
              {/* Tên món */}
              <div>
                <label className="block text-xs font-bold text-[#1F2937] mb-1">
                  Tên món *
                </label>
                <input
                  type="text"
                  required
                  value={dishFormName}
                  onChange={(e) => setDishFormName(e.target.value)}
                  placeholder="Ví dụ: Thịt mềm ướp sữa, Lẩu Mala..."
                  className="w-full h-10 px-3 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] focus:ring-2 focus:ring-[#F36C21] focus:outline-none"
                />
              </div>

              {/* Phân loại món (Requirement 3 & 6) */}
              <div>
                <label className="block text-xs font-bold text-[#1F2937] mb-1">
                  Phân loại món ăn *
                </label>
                <select
                  value={dishFormCategory}
                  onChange={(e) =>
                    setDishFormCategory(e.target.value as SetDishCategory)
                  }
                  className="w-full h-10 px-3 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs font-bold text-[#1F2937] focus:ring-2 focus:ring-[#F36C21] focus:outline-none"
                >
                  {ALL_DISH_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-[#6B7280] mt-1">
                  Món sẽ tự động hiển thị trong nhóm phân loại tương ứng.
                </p>
              </div>

              {/* Mô tả ngắn nếu có */}
              <div>
                <label className="block text-xs font-bold text-[#1F2937] mb-1">
                  Mô tả ngắn (nếu có)
                </label>
                <input
                  type="text"
                  value={dishFormDescription}
                  onChange={(e) => setDishFormDescription(e.target.value)}
                  placeholder="Ví dụ: Bò tươi ướp sữa, Cay nồng tê cay..."
                  className="w-full h-10 px-3 bg-[#FFF9F3]/60 border border-[#E8DED5] rounded-xl text-xs text-[#1F2937] focus:ring-2 focus:ring-[#F36C21] focus:outline-none"
                />
              </div>

              {/* Món nổi bật */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="dishHighlight"
                  checked={dishFormHighlight}
                  onChange={(e) => setDishFormHighlight(e.target.checked)}
                  className="w-4 h-4 text-[#F36C21] focus:ring-[#F36C21] rounded"
                />
                <label
                  htmlFor="dishHighlight"
                  className="text-xs font-bold text-[#1F2937] cursor-pointer"
                >
                  Đánh dấu là món nổi bật của Set
                </label>
              </div>

              <div className="flex gap-2 pt-3 border-t border-[#E8DED5]">
                <button
                  type="button"
                  onClick={() => {
                    setEditDishModalOpen(false);
                    setEditingDish(null);
                  }}
                  className="flex-1 py-2.5 border border-[#E8DED5] text-xs font-semibold rounded-xl text-[#4B5563] hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
                >
                  Cập nhật món
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* SUB-MODAL 2: XÁC NHẬN XÓA MÓN KHỎI SET (Requirement 7)             */}
      {/* ================================================================== */}
      {dishToDelete && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-[#E8DED5] space-y-4 animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto border border-red-200">
              <Trash2 className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1">
              <h3 className="text-base font-extrabold text-[#1F2937]">
                Xóa món khỏi Set hiện tại?
              </h3>
              <p className="text-xs text-[#6B7280]">
                Bạn có chắc muốn xóa món{' '}
                <strong className="text-[#1F2937]">"{dishToDelete.name}"</strong>{' '}
                khỏi nhóm <strong>{dishToDelete.category}</strong> của Set này?
              </p>
            </div>

            <div className="bg-[#FFF9F3] p-3 rounded-xl border border-[#E8DED5] text-[11px] text-[#6B7280] leading-relaxed">
              ℹ️ <strong>Lưu ý:</strong> Thao tác này chỉ xóa món khỏi Set hiện tại, không xóa món khỏi danh mục món ăn chung của hệ thống và không ảnh hưởng các Set khác.
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDishToDelete(null)}
                className="flex-1 py-2.5 border border-[#E8DED5] text-xs font-semibold rounded-xl text-[#4B5563] hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteDish}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Xóa khỏi Set
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* SUB-MODAL 3: XÁC NHẬN CẬP NHẬT SET & TỔNG HỢP THAY ĐỔI             */}
      {/* ================================================================== */}
      {saveConfirmationOpen && (
        <div className="fixed inset-0 z-60 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-7 shadow-2xl border border-[#E8DED5] space-y-5 animate-in zoom-in-95 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-3 pb-3 border-b border-[#E8DED5]">
              <div className="w-10 h-10 rounded-2xl bg-[#FFF1E7] text-[#E85B0C] border border-[#F36C21]/20 flex items-center justify-center shrink-0">
                <Check className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#1F2937]">
                  Xác nhận cập nhật set ăn
                </h3>
                <p className="text-xs text-[#6B7280]">
                  Vui lòng kiểm tra lại các thay đổi trước khi lưu chính thức
                </p>
              </div>
            </div>

            {/* List of Detected Changes */}
            <div className="space-y-3 text-xs">
              <p className="font-bold text-[#1F2937] uppercase tracking-wide">
                Các thay đổi được phát hiện:
              </p>

              <div className="space-y-2 bg-[#FFF9F3]/60 p-4 rounded-2xl border border-[#E8DED5]">
                {detectedDiffs.isNew ? (
                  <div className="text-emerald-700 font-bold flex items-center gap-1.5">
                    <Check className="w-4 h-4" />
                    <span>
                      Tạo mới set: {formName} ({formatVND(formAdultPrice)})
                    </span>
                  </div>
                ) : (
                  <>
                    {detectedDiffs.nameChanged && (
                      <div className="flex justify-between items-center py-1 border-b border-[#E8DED5]/60">
                        <span className="text-[#6B7280]">Tên set:</span>
                        <span className="font-bold text-[#1F2937]">
                          {detectedDiffs.oldName} →{' '}
                          <span className="text-[#E85B0C]">
                            {detectedDiffs.newName}
                          </span>
                        </span>
                      </div>
                    )}

                    {detectedDiffs.priceChanged && (
                      <div className="flex justify-between items-center py-1 border-b border-[#E8DED5]/60">
                        <span className="text-[#6B7280]">Giá người lớn:</span>
                        <span className="font-bold text-[#1F2937]">
                          {formatVND(detectedDiffs.oldPrice || 0)} →{' '}
                          <span className="text-[#E85B0C]">
                            {formatVND(detectedDiffs.newPrice || 0)}
                          </span>
                        </span>
                      </div>
                    )}

                    {detectedDiffs.statusChanged && (
                      <div className="flex justify-between items-center py-1 border-b border-[#E8DED5]/60">
                        <span className="text-[#6B7280]">Trạng thái bán:</span>
                        <span className="font-bold text-[#1F2937]">
                          {detectedDiffs.oldStatus} →{' '}
                          <span className="text-[#E85B0C]">
                            {detectedDiffs.newStatus}
                          </span>
                        </span>
                      </div>
                    )}

                    {detectedDiffs.imageChanged && (
                      <div className="flex justify-between items-center py-1 border-b border-[#E8DED5]/60">
                        <span className="text-[#6B7280]">Ảnh đại diện set:</span>
                        <span className="font-bold text-emerald-600">
                          Đã cập nhật ảnh mới
                        </span>
                      </div>
                    )}

                    {detectedDiffs.descChanged && (
                      <div className="flex justify-between items-center py-1 border-b border-[#E8DED5]/60">
                        <span className="text-[#6B7280]">Mô tả set:</span>
                        <span className="font-bold text-emerald-600">
                          Đã cập nhật nội dung mô tả
                        </span>
                      </div>
                    )}

                    {detectedDiffs.addedDishes.length > 0 && (
                      <div className="py-1 border-b border-[#E8DED5]/60">
                        <span className="text-[#6B7280] block mb-1">
                          Món thêm mới ({detectedDiffs.addedDishes.length}):
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {detectedDiffs.addedDishes.map((d, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 bg-emerald-50 text-emerald-800 rounded font-semibold text-[11px] border border-emerald-200"
                            >
                              + {d.name} ({d.category})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {detectedDiffs.removedDishes.length > 0 && (
                      <div className="py-1">
                        <span className="text-[#6B7280] block mb-1">
                          Món đã xóa khỏi set ({detectedDiffs.removedDishes.length}
                          ):
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {detectedDiffs.removedDishes.map((d, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 bg-red-50 text-red-800 rounded font-semibold text-[11px] border border-red-200"
                            >
                              - {d.name} ({d.category})
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {!detectedDiffs.nameChanged &&
                      !detectedDiffs.priceChanged &&
                      !detectedDiffs.statusChanged &&
                      !detectedDiffs.imageChanged &&
                      !detectedDiffs.descChanged &&
                      detectedDiffs.addedDishes.length === 0 &&
                      detectedDiffs.removedDishes.length === 0 && (
                        <p className="text-[#6B7280] italic">
                          Cập nhật chi tiết hoặc phân loại các món trong set.
                        </p>
                      )}
                  </>
                )}
              </div>
            </div>

            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl space-y-1 text-xs text-amber-950">
              <p className="font-bold flex items-center gap-1.5 text-amber-900">
                <Info className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Bảo toàn dữ liệu đơn hàng cũ:</span>
              </p>
              <p className="text-[11px] text-amber-800 leading-relaxed">
                Các thay đổi sẽ được áp dụng cho các đơn được tạo sau khi cập nhật. Các đơn hàng đã tạo trước đó KHÔNG bị ảnh hưởng và giữ nguyên thông tin gốc.
              </p>
            </div>

            {/* Actions */}
            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setSaveConfirmationOpen(false)}
                className="flex-1 py-3 border border-[#E8DED5] text-xs font-semibold rounded-xl text-[#4B5563] hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Quay lại
              </button>
              <button
                type="button"
                onClick={handleFinalSave}
                className="flex-1 py-3 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Xác nhận cập nhật</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* SUB-MODAL 4: XÁC NHẬN THAY ĐỔI TRẠNG THÁI SET                      */}
      {/* ================================================================== */}
      {pendingStatusChange !== null && (
        <div className="fixed inset-0 z-70 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#E8DED5] space-y-4 animate-in zoom-in-95">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF1E7] text-[#E85B0C] flex items-center justify-center mx-auto border border-[#F36C21]/20">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-1.5">
              <h3 className="text-base font-extrabold text-[#1F2937]">
                Xác nhận thay đổi trạng thái Set
              </h3>
              <p className="text-xs text-[#4B5563] leading-relaxed">
                {pendingStatusChange === false
                  ? `Bạn có chắc muốn ngừng bán Set ${formName}?`
                  : `Bạn có chắc muốn mở bán lại Set ${formName}?`}
              </p>
            </div>

            <div className="bg-[#FFF9F3] p-3.5 rounded-xl border border-[#E8DED5] text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Trạng thái cũ:</span>
                <span className="font-bold text-[#1F2937]">
                  {formIsSelling ? 'Đang bán' : 'Ngừng bán'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Trạng thái mới:</span>
                <span className="font-bold text-[#E85B0C]">
                  {pendingStatusChange ? 'Đang bán' : 'Ngừng bán'}
                </span>
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingStatusChange(null)}
                className="flex-1 py-2.5 border border-[#E8DED5] text-xs font-semibold rounded-xl text-[#4B5563] hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormIsSelling(pendingStatusChange);
                  setPendingStatusChange(null);
                }}
                className="flex-1 py-2.5 bg-[#F36C21] hover:bg-[#E85B0C] text-white text-xs font-bold rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
