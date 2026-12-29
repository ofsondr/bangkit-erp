import type { ComponentType, SVGProps } from "react"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"
import {
  Add01Icon,
  Alert02Icon,
  AlertCircleIcon,
  Archive02Icon,
  ArrowDataTransferHorizontalIcon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowLeft02Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  ArrowUpRight01Icon,
  BarChartIcon,
  BookOpen01Icon,
  Building03Icon,
  Calendar03Icon,
  CalendarCheckIn01Icon,
  Cancel01Icon,
  CancelCircleIcon,
  CheckListIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  Copy01Icon,
  DatabaseIcon,
  Delete02Icon,
  DeliveryTruck01Icon,
  DollarCircleIcon,
  Download04Icon,
  File02Icon,
  FileAttachmentIcon,
  FileVerifiedIcon,
  FloppyDiskIcon,
  GridViewIcon,
  HelpCircleIcon,
  InboxIcon,
  InformationCircleIcon,
  Invoice02Icon,
  Layers01Icon,
  Loading03Icon,
  Logout03Icon,
  Moon02Icon,
  MoreHorizontalIcon,
  Notification02Icon,
  PackageIcon,
  PaperclipIcon,
  PencilEdit02Icon,
  PrinterIcon,
  RefreshIcon,
  Search01Icon,
  SecurityCheckIcon,
  SentIcon,
  ShieldEnergyIcon,
  ShoppingBag02Icon,
  SidebarLeftIcon,
  Sun03Icon,
  Task01Icon,
  TaskDone01Icon,
  Tick02Icon,
  TickDouble02Icon,
  Undo02Icon,
  Upload04Icon,
  UserMultipleIcon,
  ViewIcon,
  ViewOffSlashIcon,
  Wallet02Icon,
  WarehouseIcon,
} from "@hugeicons/core-free-icons"

export type IconProps = Omit<SVGProps<SVGSVGElement>, "color"> & {
  size?: string | number
  strokeWidth?: number
  color?: string
}

export type IconComponent = ComponentType<IconProps>

function createHugeIcon(icon: IconSvgElement, displayName: string): IconComponent {
  function WrappedIcon({
    strokeWidth = 1.75,
    ...props
  }: IconProps) {
    return (
      <HugeiconsIcon
        icon={icon}
        strokeWidth={strokeWidth}
        {...props}
      />
    )
  }
  WrappedIcon.displayName = displayName
  return WrappedIcon
}

export const AlertCircle = createHugeIcon(AlertCircleIcon, "AlertCircle")
export const AlertTriangle = createHugeIcon(Alert02Icon, "AlertTriangle")
export const AngleLeft = createHugeIcon(ArrowLeft01Icon, "AngleLeft")
export const AngleRight = createHugeIcon(ArrowRight01Icon, "AngleRight")
export const Archive = createHugeIcon(Archive02Icon, "Archive")
export const ArrowLeft = createHugeIcon(ArrowLeft02Icon, "ArrowLeft")
export const ArrowSwapHorizontal = createHugeIcon(
  ArrowDataTransferHorizontalIcon,
  "ArrowSwapHorizontal"
)
export const ArrowUpRight = createHugeIcon(ArrowUpRight01Icon, "ArrowUpRight")
export const Bell = createHugeIcon(Notification02Icon, "Bell")
export const BookOpen = createHugeIcon(BookOpen01Icon, "BookOpen")
export const Building2 = createHugeIcon(Building03Icon, "Building2")
export const Calendar = createHugeIcon(Calendar03Icon, "Calendar")
export const CalendarCheck = createHugeIcon(
  CalendarCheckIn01Icon,
  "CalendarCheck"
)
export const CalendarDays = createHugeIcon(Calendar03Icon, "CalendarDays")
export const ChartBar = createHugeIcon(BarChartIcon, "ChartBar")
export const Check = createHugeIcon(Tick02Icon, "Check")
export const CheckCircle = createHugeIcon(CheckmarkCircle02Icon, "CheckCircle")
export const CheckRead = createHugeIcon(TickDouble02Icon, "CheckRead")
export const ChevronDown = createHugeIcon(ArrowDown01Icon, "ChevronDown")
export const ChevronLeft = createHugeIcon(ArrowLeft01Icon, "ChevronLeft")
export const ChevronRight = createHugeIcon(ArrowRight01Icon, "ChevronRight")
export const ChevronUp = createHugeIcon(ArrowUp01Icon, "ChevronUp")
export const ClipboardCheck = createHugeIcon(TaskDone01Icon, "ClipboardCheck")
export const ClipboardList = createHugeIcon(Task01Icon, "ClipboardList")
export const Copy = createHugeIcon(Copy01Icon, "Copy")
export const Database = createHugeIcon(DatabaseIcon, "Database")
export const DollarCircle = createHugeIcon(DollarCircleIcon, "DollarCircle")
export const Download = createHugeIcon(Download04Icon, "Download")
export const Eye = createHugeIcon(ViewIcon, "Eye")
export const EyeOff = createHugeIcon(ViewOffSlashIcon, "EyeOff")
export const FileAttachment = createHugeIcon(
  FileAttachmentIcon,
  "FileAttachment"
)
export const FileText = createHugeIcon(File02Icon, "FileText")
export const FileVerified = createHugeIcon(FileVerifiedIcon, "FileVerified")
export const Grid2 = createHugeIcon(GridViewIcon, "Grid2")
export const HelpCircle = createHugeIcon(HelpCircleIcon, "HelpCircle")
export const History = createHugeIcon(Clock01Icon, "History")
export const Inbox = createHugeIcon(InboxIcon, "Inbox")
export const InfoCircle = createHugeIcon(InformationCircleIcon, "InfoCircle")
export const Invoice = createHugeIcon(Invoice02Icon, "Invoice")
export const Layers = createHugeIcon(Layers01Icon, "Layers")
export const ListCheck = createHugeIcon(CheckListIcon, "ListCheck")
export const Loader = createHugeIcon(Loading03Icon, "Loader")
export const Logout = createHugeIcon(Logout03Icon, "Logout")
export const Moon = createHugeIcon(Moon02Icon, "Moon")
export const MoreH = createHugeIcon(MoreHorizontalIcon, "MoreH")
export const Package = createHugeIcon(PackageIcon, "Package")
export const Paperclip = createHugeIcon(PaperclipIcon, "Paperclip")
export const Pen = createHugeIcon(PencilEdit02Icon, "Pen")
export const Plus = createHugeIcon(Add01Icon, "Plus")
export const Printer = createHugeIcon(PrinterIcon, "Printer")
export const Refresh = createHugeIcon(RefreshIcon, "Refresh")
export const Save = createHugeIcon(FloppyDiskIcon, "Save")
export const Search = createHugeIcon(Search01Icon, "Search")
export const Send = createHugeIcon(SentIcon, "Send")
export const ShieldAlert = createHugeIcon(ShieldEnergyIcon, "ShieldAlert")
export const ShieldCheck = createHugeIcon(SecurityCheckIcon, "ShieldCheck")
export const ShoppingBag = createHugeIcon(ShoppingBag02Icon, "ShoppingBag")
export const SidebarLeft = createHugeIcon(SidebarLeftIcon, "SidebarLeft")
export const Sun = createHugeIcon(Sun03Icon, "Sun")
export const Trash2 = createHugeIcon(Delete02Icon, "Trash2")
export const Truck = createHugeIcon(DeliveryTruck01Icon, "Truck")
export const Undo = createHugeIcon(Undo02Icon, "Undo")
export const Upload = createHugeIcon(Upload04Icon, "Upload")
export const Users = createHugeIcon(UserMultipleIcon, "Users")
export const Wallet = createHugeIcon(Wallet02Icon, "Wallet")
export const Warehouse = createHugeIcon(WarehouseIcon, "Warehouse")
export const X = createHugeIcon(Cancel01Icon, "X")
export const XCircle = createHugeIcon(CancelCircleIcon, "XCircle")
