import type { itemRequests as Ar } from "../ar/itemRequests";

export const itemRequests: typeof Ar = {
  // Page
  title: "Item requests",
  subtitle: "Can't find an item in the catalog? Request it and the Montra team will review it.",
  requestNew: "Request an item",

  // Form
  formTitle: "Item request",
  formDescription: "The more detail you add, the faster the review.",
  name: "Item name in English",
  nameHint: "If it has an English name on the part or in the manufacturer's catalog.",
  nameAr: "Item name in Arabic",
  nameArHint: "The name customers search for. If you don't know it, just enter the English name.",
  category: "Category",
  categoryPlaceholder: "Choose a category",
  categoryNote: "Category note",
  categoryNotePlaceholder: "e.g. we need a new category called…",
  brand: "Brand",
  description: "Description",
  descriptionPlaceholder: "Size, model, usage…",
  optional: "optional",
  submit: "Send request",
  submitting: "Sending…",
  cancel: "Cancel",
  nameRequired: "Enter the item name in Arabic or English",
  categoryRequired: "Choose a category",
  fixErrors: "Check the highlighted fields",
  submitted: "Request sent — the team will review it",
  submitFailed: "Couldn't send the request. Try again.",

  // Photos
  photos: "Item photos",
  photosHint: "Add up to {max} photos. They help the team review your request faster.",
  addPhotos: "Add photos",
  uploading: "Uploading…",
  removePhoto: "Remove photo",
  maxPhotos: "Up to {max} photos",
  uploadFailed: "Couldn't upload {name}",
  photoAlt: "Photo {n}",

  // Similar items
  similarFound: "Similar items already exist. Add your price and stock to one of them instead of requesting a new item:",
  addListingInstead: "List this item",

  // List
  listTitle: "Your requests",
  colItem: "Item",
  colCategory: "Category",
  colDate: "Requested",
  colStatus: "Status",
  colNotes: "Notes",
  colActions: "Actions",
  rejectionReason: "Reason: {reason}",
  mergedNote: "This item is already in the catalog",
  approvedNote: "The item was added to the catalog",
  cancelRequest: "Withdraw",
  cancelConfirmTitle: "Withdraw this request?",
  cancelConfirmDescription: "The request will be cancelled and won't be reviewed. You can send a new one later.",
  cancelled: "Request withdrawn",
  cancelFailed: "Couldn't withdraw the request. Try again.",
  loadFailed: "Couldn't load your requests",
  empty: "No requests yet",
  emptyDescription: "If you sell an item that isn't in the catalog, request it here.",
};
