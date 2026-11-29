import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, CSSProperties, DragEvent } from 'react'
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist'
import QRCode from 'qrcode'
import { Activity, ArrowDownToLine, ArrowLeftRight, BadgeCheck, Bell, BriefcaseBusiness, Check, ChevronDown, ChevronLeft, ChevronRight, CircleHelp, CloudUpload, Copy, FileArchive, FileImage, FilePlus2, FileText, FolderOpen, Grid2X2, History, ImagePlus, LayoutDashboard, Link2, Moon, MoreHorizontal, Phone, Plus, Redo2, RotateCcw, Save, Search, Settings, ShieldCheck, Sparkles, Sun, Trash2, Undo2, Upload, UserRound, Users, X, ZoomIn, ZoomOut } from 'lucide-react'
import './ai-preview.css'
import './typography-effects.css'
import './editor-enhancements.css'

type Field = 'FULL_NAME' | 'POSITION' | 'EMPLOYEE_ID' | 'PHONE_NUMBER'
type Employee = { PHOTO: string; FULL_NAME: string; POSITION: string; EMPLOYEE_ID: string; PHONE_NUMBER: string }
type PhotoAdjustments = { brightness: number; contrast: number; saturation: number }
type TextStyle = { fontFamily: string; fontSize: number; fontWeight: number; opacity: number; bold: boolean; italic: boolean; color: string; align: 'left' | 'center' | 'right'; letterSpacing: number; lineHeight: number; textTransform: 'none' | 'uppercase' | 'lowercase' | 'capitalize'; underline: boolean; shadowColor: string; shadowOpacity: number; shadowX: number; shadowY: number; shadowBlur: number; outlineColor: string; outlineWidth: number; highlightColor: string; highlightOpacity: number; highlightPadding: number; strikethrough: boolean; verticalAlign: 'top' | 'middle' | 'bottom' }
type CustomFont = { family: string; dataUrl: string }
type EditorSnapshot = { employee: Employee; mapping: Record<Field | 'PHOTO', string>; pageTextValues: Record<string, string>; textStyleOverrides: Record<string, Partial<TextStyle>> }
type EditorHistory = { present: EditorSnapshot; past: EditorSnapshot[]; future: EditorSnapshot[] }
type BrandPreset = { id: string; name: string; styles: Record<Field, Partial<TextStyle>> }
type CardStyleVariables = CSSProperties & Partial<Record<`--${string}`, string>>
type TemplateObject = { id: string; label: string; value: string; type: string; page?: number; textStyle?: Partial<TextStyle>; bounds?: { x: number; y: number; width: number; height: number; fontSize: number; fontFamily: string; bold: boolean; italic: boolean; fill: string; background: string; centered: boolean } }
type Template = { name: string; source: string; kind: string; width: number; height: number; preview?: string; pages?: string[]; pdfDocument?: PDFDocumentProxy; pdfLoadingTask?: PDFDocumentLoadingTask; photoFrame?: { x: number; y: number; width: number; height: number; page: number }; objects: TemplateObject[] }
type StoredTemplate = { id: string; name: string; size: number; createdAt: string }
type ExportRecord = { id: string; employee: string; format: string; createdAt: string }

function isPdfBackedTemplate(template: Template | null | undefined): template is Template {
  return template?.kind === 'AI' || template?.kind === 'PDF'
}

const fields: { key: Field; label: string; icon: typeof UserRound }[] = [
  { key: 'FULL_NAME', label: 'Full name', icon: UserRound },
  { key: 'POSITION', label: 'Position', icon: BriefcaseBusiness },
  { key: 'EMPLOYEE_ID', label: 'Employee ID', icon: BadgeCheck },
  { key: 'PHONE_NUMBER', label: 'Phone number', icon: Phone },
]
const initialEmployee: Employee = { PHOTO: '', FULL_NAME: 'Nguyen Minh Anh', POSITION: 'Senior Product Designer', EMPLOYEE_ID: 'EMP-0248', PHONE_NUMBER: '+84 912 345 678' }
const sampleRows: Employee[] = [
  initialEmployee,
  { ...initialEmployee, FULL_NAME: 'Tran Quoc Bao', POSITION: 'Frontend Engineer', EMPLOYEE_ID: 'EMP-0249', PHONE_NUMBER: '+84 938 220 119' },
  { ...initialEmployee, FULL_NAME: 'Le Thu Ha', POSITION: 'People & Culture Lead', EMPLOYEE_ID: 'EMP-0250', PHONE_NUMBER: '+84 903 118 664' },
]

function formatVietnameseUppercase(value: string) {
  return value.normalize('NFC').toLocaleUpperCase('vi-VN')
}

function formatEmployeeField(key: Field, value: string) {
  return key === 'FULL_NAME' || key === 'POSITION' ? formatVietnameseUppercase(value) : value
}

function formatTextWithStyle(value: string, style: Pick<TextStyle, 'textTransform'>) {
  if (style.textTransform === 'uppercase') return value.toLocaleUpperCase('vi-VN')
  if (style.textTransform === 'lowercase') return value.toLocaleLowerCase('vi-VN')
  if (style.textTransform === 'capitalize') return value.replace(/\b\p{L}[\p{L}\p{M}]*/gu, (word) => word.charAt(0).toLocaleUpperCase('vi-VN') + word.slice(1).toLocaleLowerCase('vi-VN'))
  return value
}

function escapeVCardValue(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')
}

function employeeVCard(employee: Employee) {
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCardValue(employee.FULL_NAME)}`,
    `TITLE:${escapeVCardValue(employee.POSITION)}`,
    `UID:${escapeVCardValue(employee.EMPLOYEE_ID)}`,
    `TEL;TYPE=CELL:${escapeVCardValue(employee.PHONE_NUMBER)}`,
    'END:VCARD',
  ].join('\r\n')
}

function makeEmployeeQr(employee: Employee) {
  return QRCode.toDataURL(employeeVCard(employee), { errorCorrectionLevel: 'M', margin: 1, width: 256 })
}

function normalizePhotoMatch(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]/g, '')
}

function measureTextWidth(text: string, style: TextStyle) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d')
  if (!context) return text.length * style.fontSize * 0.6
  const family = style.fontFamily.includes(',') ? style.fontFamily : `"${style.fontFamily}"`
  context.font = `${style.italic ? 'italic ' : ''}${style.fontWeight} ${style.fontSize}px ${family}`
  if ('letterSpacing' in context) context.letterSpacing = `${style.letterSpacing}px`
  return context.measureText(formatTextWithStyle(text, style)).width + Math.max(0, text.length - 1) * style.letterSpacing
}

function fitTextStyle(text: string, style: TextStyle, maxWidth: number, maxHeight: number): TextStyle {
  if (!text || maxWidth <= 0 || maxHeight <= 0) return style
  const widthRatio = maxWidth / Math.max(1, measureTextWidth(text, style))
  const heightRatio = maxHeight / Math.max(1, style.fontSize * style.lineHeight)
  const fitRatio = Math.min(1, widthRatio, heightRatio)
  if (fitRatio >= 1) return style
  return { ...style, fontSize: Math.max(6, style.fontSize * fitRatio) }
}

function textOverflowsBounds(text: string, style: TextStyle, maxWidth: number, maxHeight: number) {
  return measureTextWidth(text, style) > maxWidth + 1 || style.fontSize * style.lineHeight > maxHeight * 1.08
}

const defaultTextEffects = { shadowColor: '#000000', shadowOpacity: 0, shadowX: 0, shadowY: 2, shadowBlur: 4, outlineColor: '#ffffff', outlineWidth: 0, highlightColor: '#fff2a8', highlightOpacity: 0, highlightPadding: 3, strikethrough: false, verticalAlign: 'middle' as const }
const defaultTextStyles: Record<Field, TextStyle> = {
  FULL_NAME: { ...defaultTextEffects, fontFamily: 'Manrope, sans-serif', fontSize: 24, fontWeight: 700, opacity: 100, bold: true, italic: false, color: '#1f3935', align: 'left', letterSpacing: 0, lineHeight: 1.2, textTransform: 'uppercase', underline: false },
  POSITION: { ...defaultTextEffects, fontFamily: 'DM Sans, sans-serif', fontSize: 13, fontWeight: 400, opacity: 100, bold: false, italic: false, color: '#63716a', align: 'left', letterSpacing: 0, lineHeight: 1.25, textTransform: 'uppercase', underline: false },
  EMPLOYEE_ID: { ...defaultTextEffects, fontFamily: 'DM Mono, monospace', fontSize: 11, fontWeight: 400, opacity: 100, bold: false, italic: false, color: '#1f3935', align: 'left', letterSpacing: 0, lineHeight: 1.2, textTransform: 'none', underline: false },
  PHONE_NUMBER: { ...defaultTextEffects, fontFamily: 'DM Mono, monospace', fontSize: 11, fontWeight: 400, opacity: 100, bold: false, italic: false, color: '#1f3935', align: 'left', letterSpacing: 0, lineHeight: 1.2, textTransform: 'none', underline: false },
}
const fontChoices = [
  'Arial, sans-serif', 'Manrope, sans-serif', 'DM Sans, sans-serif', 'DM Mono, monospace',
  'Poppins, sans-serif', 'Montserrat, sans-serif', 'Roboto, sans-serif', 'Noto Sans, sans-serif',
  'Oswald, sans-serif', 'Bebas Neue, sans-serif', 'Georgia, serif', 'Playfair Display, serif',
  'Times New Roman, serif', 'Verdana, sans-serif', 'Courier New, monospace', 'Caveat, cursive',
]

const defaultPhotoAdjustments: PhotoAdjustments = { brightness: 100, contrast: 100, saturation: 100 }
const maxExportPixels = 24_000_000
const sourcePhotoFrameSize = 200

function createPhotoFilterMarkup(adjustments: PhotoAdjustments) {
  const brightness = adjustments.brightness / 100
  const contrast = adjustments.contrast / 100
  const slope = brightness * contrast
  const intercept = brightness * (0.5 - contrast * 0.5)
  return `<filter id="photo-adjustments" color-interpolation-filters="sRGB"><feComponentTransfer><feFuncR type="linear" slope="${slope}" intercept="${intercept}"/><feFuncG type="linear" slope="${slope}" intercept="${intercept}"/><feFuncB type="linear" slope="${slope}" intercept="${intercept}"/></feComponentTransfer><feColorMatrix type="saturate" values="${adjustments.saturation / 100}"/></filter>`
}

function resolveTextStyle(key: Field, object?: TemplateObject, overrides?: Record<string, Partial<TextStyle>>, overrideKey: string = key): TextStyle {
  const source = object?.bounds
    ? { fontFamily: object.bounds.fontFamily, fontSize: object.bounds.fontSize, fontWeight: object.bounds.bold ? 700 : 400, opacity: 100, bold: object.bounds.bold, italic: object.bounds.italic, color: object.bounds.fill, align: object.bounds.centered ? 'center' as const : 'left' as const }
    : object?.textStyle
  return { ...defaultTextStyles[key], ...source, ...overrides?.[overrideKey] }
}

function colorWithOpacity(color: string, opacity: number) {
  const match = color.match(/^#([0-9a-f]{6})$/i)
  if (!match) return `rgba(0,0,0,${Math.max(0, Math.min(100, opacity)) / 100})`
  const value = Number.parseInt(match[1], 16)
  return `rgba(${value >> 16},${(value >> 8) & 255},${value & 255},${Math.max(0, Math.min(100, opacity)) / 100})`
}

function svgFontFaceMarkup(fonts: CustomFont[]) {
  if (!fonts.length) return ''
  const faces = fonts.map(({ family, dataUrl }) => `@font-face{font-family:"${family}";src:url("${dataUrl}")}`).join('')
  return `<defs><style>${faces}</style></defs>`
}

function safeSvg(text: string) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
  if (doc.querySelector('parsererror') || doc.documentElement.tagName.toLowerCase() !== 'svg') throw new Error('Invalid SVG template')
  doc.querySelectorAll('script, foreignObject, iframe, object, embed').forEach((node) => node.remove())
  ;[doc.documentElement, ...doc.querySelectorAll('*')].forEach((node) => {
    [...node.attributes].forEach((attribute) => {
      const isReference = attribute.name === 'href' || attribute.name.endsWith(':href')
      const isSafeReference = attribute.value.startsWith('#') || /^data:image\/(png|jpeg);base64,/i.test(attribute.value)
      if (/^on/i.test(attribute.name) || (isReference && !isSafeReference) || (attribute.name === 'style' && /url\s*\(/i.test(attribute.value) && !/url\(\s*['"]?#[-\w]+['"]?\s*\)/i.test(attribute.value))) node.removeAttribute(attribute.name)
    })
  })
  return new XMLSerializer().serializeToString(doc.documentElement)
}

function parseTemplate(source: string, name: string): Template {
  const clean = safeSvg(source)
  const doc = new DOMParser().parseFromString(clean, 'image/svg+xml')
  const root = doc.documentElement
  const viewBox = root.getAttribute('viewBox')?.split(/[ ,]+/).map(Number)
  const width = Number(root.getAttribute('width')) || viewBox?.[2] || 1050
  const height = Number(root.getAttribute('height')) || viewBox?.[3] || 600
  const objects: TemplateObject[] = [...root.querySelectorAll('text')].map((node, index) => {
    if (!node.id) node.id = `editable-text-${index + 1}`
    const readStyle = (property: string) => {
      let current: Element | null = node
      while (current) {
        const value = current.getAttribute(property) || current.getAttribute('style')?.split(';').map((entry) => entry.trim()).find((entry) => entry.toLowerCase().startsWith(`${property}:`))?.split(':').slice(1).join(':').trim()
        if (value) return value
        current = current.parentElement
      }
      return ''
    }
    const fontSize = Number.parseFloat(readStyle('font-size'))
    const rawFontWeight = readStyle('font-weight')
    const parsedFontWeight = Number.parseInt(rawFontWeight, 10)
    const fontWeight = Number.isFinite(parsedFontWeight) ? Math.min(900, Math.max(100, parsedFontWeight)) : /bold|bolder/i.test(rawFontWeight) ? 700 : 400
    const anchor = readStyle('text-anchor')
    const value = node.textContent?.trim() || ''
    const size = Number.isFinite(fontSize) ? fontSize : 16
    const measuredWidth = Math.max(size, value.length * size * 0.6)
    const parsedX = Number.parseFloat(node.getAttribute('x') || '0')
    const parsedY = Number.parseFloat(node.getAttribute('y') || '0')
    const textX = Number.isFinite(parsedX) ? parsedX : 0
    const textY = Number.isFinite(parsedY) ? parsedY : 0
    const centered = anchor === 'middle'
    const rightAligned = anchor === 'end'
    const fontFamily = readStyle('font-family').split(',')[0].trim().replace(/^['"]|['"]$/g, '') || 'Arial'
    const italic = /italic|oblique/i.test(readStyle('font-style'))
    const fill = readStyle('fill') || '#000000'
    return {
      id: node.id,
      label: value || `Text object ${index + 1}`,
      value,
      type: 'text',
      bounds: {
        x: textX - (centered ? measuredWidth / 2 : rightAligned ? measuredWidth : 0),
        y: textY - size,
        width: measuredWidth,
        height: size * 1.2,
        fontSize: size,
        fontFamily,
        bold: fontWeight >= 600,
        italic,
        fill,
        background: 'transparent',
        centered,
      },
      textStyle: {
        fontFamily,
        ...(Number.isFinite(fontSize) ? { fontSize } : {}),
        ...(rawFontWeight ? { fontWeight, bold: fontWeight >= 600 } : {}),
        italic,
        color: fill,
        ...(anchor ? { align: anchor === 'middle' ? 'center' as const : anchor === 'end' ? 'right' as const : 'left' as const } : {}),
      },
    }
  })
  root.querySelectorAll('image').forEach((node, index) => {
    if (!node.id) node.id = `editable-image-${index + 1}`
    objects.push({ id: node.id, label: node.id, value: '', type: 'image' })
  })
  return { name, source: new XMLSerializer().serializeToString(root), kind: 'SVG', width, height, objects }
}

async function analyzePdfCompatible(data: ArrayBuffer) {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(data.slice(0)) })
  let keepDocument = false
  try {
    const pdfDocument = await loadingTask.promise
    const previews: string[] = []
    const objects: Template['objects'] = []
    let photoFrame: Template['photoFrame']
    let width = 1050
    let height = 600
    for (let pageNumber = 1; pageNumber <= pdfDocument.numPages; pageNumber++) {
      const page = await pdfDocument.getPage(pageNumber)
      const scale = 3
      const viewport = page.getViewport({ scale })
      if (pageNumber === 1) {
        width = Math.round(viewport.width / scale)
        height = Math.round(viewport.height / scale)
      }
      const canvas = window.document.createElement('canvas')
      canvas.width = Math.ceil(viewport.width)
      canvas.height = Math.ceil(viewport.height)
      const context = canvas.getContext('2d', { willReadFrequently: true })
      if (!context) throw new Error('Could not create a PDF preview canvas.')
      await page.render({ canvas, canvasContext: context, viewport }).promise
      previews.push(canvas.toDataURL('image/png'))
      const operatorList = await page.getOperatorList()
      const operatorNames = new Map(Object.entries(pdfjs.OPS).map(([name, value]) => [value, name]))
      const stack: number[][] = []
      let matrix = [1, 0, 0, 1, 0, 0]
      const imageFrames: NonNullable<Template['photoFrame']>[] = []
      operatorList.fnArray.forEach((operator, index) => {
        const name = operatorNames.get(operator)
        const args = operatorList.argsArray[index] as number[] | [string, number, number] | null
        if (name === 'save') stack.push([...matrix])
        else if (name === 'restore') matrix = stack.pop() || [1, 0, 0, 1, 0, 0]
        else if (name === 'transform' && Array.isArray(args) && args.length === 6) {
          const [a, b, c, d, e, f] = args as number[]
          const [mA, mB, mC, mD, mE, mF] = matrix
          matrix = [mA * a + mC * b, mB * a + mD * b, mA * c + mC * d, mB * c + mD * d, mA * e + mC * f + mE, mB * e + mD * f + mF]
        } else if (name === 'paintImageXObject' && Array.isArray(args)) {
          const [a, b, c, d, e, f] = matrix
          const points = [[e, f], [a + e, b + f], [c + e, d + f], [a + c + e, b + d + f]]
          const xs = points.map((point) => point[0])
          const ys = points.map((point) => point[1])
          const left = Math.min(...xs)
          const right = Math.max(...xs)
          const bottom = Math.min(...ys)
          const top = Math.max(...ys)
          const frameWidth = right - left
          const frameHeight = top - bottom
          if (frameWidth > 35 && frameHeight > 35 && Math.abs(frameWidth / frameHeight - 1) < 0.15 && left < page.view[2] * 0.45 && top < page.view[3] * 0.9) {
            imageFrames.push({ x: left, y: page.view[3] - top, width: frameWidth, height: frameHeight, page: pageNumber })
          }
        }
      })
      const portraitFrame = imageFrames.at(-1)
      if (!photoFrame && portraitFrame) photoFrame = portraitFrame
      const content = await page.getTextContent()
      let fill = '#000000'
      let fontName = ''
      const fillsByText = new Map<string, string>()
      const normalizeText = (text: string) => text.replace(/\s+/g, ' ').trim()
      operatorList.fnArray.forEach((operator, index) => {
        const operatorName = operatorNames.get(operator)
        const args = operatorList.argsArray[index]
        if (operatorName === 'setFillRGBColor' && Array.isArray(args) && typeof args[0] === 'string') {
          fill = args[0]
        } else if (operatorName === 'setFillGray' && Array.isArray(args) && typeof args[0] === 'number') {
          const value = Math.round(Math.max(0, Math.min(1, args[0])) * 255).toString(16).padStart(2, '0')
          fill = `#${value}${value}${value}`
        } else if (operatorName === 'setFillCMYKColor' && Array.isArray(args) && args.length >= 4 && args.every((value) => typeof value === 'number')) {
          const [cyan, magenta, yellow, black] = args as number[]
          const channel = (value: number) => Math.round(255 * (1 - Math.min(1, value * (1 - black) + black))).toString(16).padStart(2, '0')
          fill = `#${channel(cyan)}${channel(magenta)}${channel(yellow)}`
        } else if (operatorName === 'setFont' && Array.isArray(args) && typeof args[0] === 'string') {
          fontName = args[0]
        } else if ((operatorName === 'showText' || operatorName === 'showSpacedText') && Array.isArray(args) && Array.isArray(args[0])) {
          const text = args[0].flatMap((glyph) => glyph && typeof glyph === 'object' && 'unicode' in glyph && typeof glyph.unicode === 'string' ? [glyph.unicode] : []).join('')
          if (text.trim()) fillsByText.set(`${fontName}\u0000${normalizeText(text)}`, fill)
        }
      })
      const sampleBackground = (x: number, y: number, boundsWidth: number, boundsHeight: number) => {
        const offsets = [
          [-2, boundsHeight * 0.25], [-2, boundsHeight * 0.5], [-2, boundsHeight * 0.75],
          [boundsWidth + 2, boundsHeight * 0.25], [boundsWidth + 2, boundsHeight * 0.5], [boundsWidth + 2, boundsHeight * 0.75],
          [boundsWidth * 0.2, -2], [boundsWidth * 0.5, -2], [boundsWidth * 0.8, -2],
          [boundsWidth * 0.2, boundsHeight + 2], [boundsWidth * 0.5, boundsHeight + 2], [boundsWidth * 0.8, boundsHeight + 2],
        ]
        const colors = new Map<string, number>()
        offsets.forEach(([offsetX, offsetY]) => {
          const [canvasX, canvasY] = viewport.convertToViewportPoint(x + offsetX, page.view[3] - y - offsetY)
          const pixelX = Math.round(canvasX)
          const pixelY = Math.round(canvasY)
          if (pixelX < 0 || pixelY < 0 || pixelX >= canvas.width || pixelY >= canvas.height) return
          const pixel = context.getImageData(pixelX, pixelY, 1, 1).data
          const channels = [...pixel.slice(0, 3)].map((value) => Math.round(value / 8) * 8)
          const color = `#${channels.map((value) => Math.min(255, value).toString(16).padStart(2, '0')).join('')}`
          colors.set(color, (colors.get(color) || 0) + 1)
        })
        return [...colors].sort((a, b) => b[1] - a[1])[0]?.[0] || '#ffffff'
      }
      objects.push(...content.items.flatMap((item, index) => {
        if (!('str' in item) || !item.str.trim()) return []
        const value = item.str.trim()
        const [scaleX, scaleY, , , x, baseline] = item.transform
        const fontSize = Math.hypot(scaleX, scaleY)
        const font = page.commonObjs.has(item.fontName)
          ? page.commonObjs.get(item.fontName) as { loadedName?: string; bold?: boolean; italic?: boolean }
          : undefined
        const y = page.view[3] - baseline - item.height
        const boxWidth = item.width
        const boxHeight = item.height
        const fontFamily = font?.loadedName || content.styles[item.fontName]?.fontFamily || 'sans-serif'
        return [{
          id: `pdf-text-${pageNumber}-${index}`,
          label: `Page ${pageNumber}: ${value}`,
          value,
          type: 'text',
          page: pageNumber,
          bounds: {
            x,
            y,
            width: boxWidth,
            height: boxHeight,
            fontSize,
            fontFamily,
            bold: Boolean(font?.bold),
            italic: Boolean(font?.italic),
            fill: fillsByText.get(`${item.fontName}\u0000${normalizeText(value)}`) || '#252525',
            background: sampleBackground(x, y, boxWidth, boxHeight),
            centered: Math.abs(x + boxWidth / 2 - (page.view[0] + page.view[2]) / 2) <= Math.max(1.5, boxWidth * 0.03),
          },
        }]
      }))
    }
    keepDocument = true
    return {
      width,
      height,
      preview: previews[0],
      previews,
      pdfDocument,
      pdfLoadingTask: loadingTask,
      photoFrame,
      objects,
      pageCount: pdfDocument.numPages,
    }
  } finally {
    if (!keepDocument) await loadingTask.destroy()
  }
}

async function renderPdfPage(pdfDocument: PDFDocumentProxy, pageNumber: number, scale: number, overlays: LiveTextOverlay[]) {
  const page = await pdfDocument.getPage(pageNumber)
  const requestedViewport = page.getViewport({ scale })
  const safeScale = Math.min(1, Math.sqrt(maxExportPixels / (requestedViewport.width * requestedViewport.height)), 32767 / requestedViewport.width, 32767 / requestedViewport.height)
  const wasCapped = safeScale < 1
  const viewport = wasCapped ? page.getViewport({ scale: scale * safeScale }) : requestedViewport
  const canvas = window.document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not create the high-resolution export canvas.')
  await page.render({ canvas, canvasContext: context, viewport }).promise
  const textContent = await page.getTextContent()
  overlays.forEach((overlay) => {
    const itemIndex = Number(overlay.key.match(/-(\d+)$/)?.[1])
    const item = textContent.items[itemIndex]
    if (!item || !('fontName' in item)) return
    const font = page.commonObjs.has(item.fontName) ? page.commonObjs.get(item.fontName) as { loadedName?: string } : undefined
    const fontFamily = font?.loadedName || overlay.fontFamily
    const text = overlay.employeeField ? formatEmployeeField(overlay.employeeField, overlay.value) : overlay.value
    const left = (overlay.x - page.view[0]) * viewport.scale
    const top = overlay.y * viewport.scale
    const width = overlay.width * viewport.scale
    const height = overlay.height * viewport.scale
    context.save()
    context.fillStyle = overlay.background
    context.fillRect(left, top, width, height)
    context.font = `${overlay.italic ? 'italic ' : ''}${overlay.fontWeight} ${overlay.fontSize * viewport.scale}px ${fontFamily}`
    if ('letterSpacing' in context) context.letterSpacing = `${overlay.letterSpacing * viewport.scale}px`
    const renderedText = formatTextWithStyle(text, overlay)
    const textX = overlay.align === 'center' ? left + width / 2 : overlay.align === 'right' ? left + width - 1 : left + 1
    const baseline = (overlay.verticalAlign === 'top' ? overlay.y + overlay.fontSize : overlay.verticalAlign === 'middle' ? overlay.baseline : overlay.y + overlay.height) * viewport.scale
    const metrics = context.measureText(renderedText)
    const textWidth = metrics.width + Math.max(0, renderedText.length - 1) * overlay.letterSpacing * viewport.scale
    const textLeft = overlay.align === 'center' ? textX - textWidth / 2 : overlay.align === 'right' ? textX - textWidth : textX
    const padding = overlay.highlightPadding * viewport.scale
    if (overlay.highlightOpacity > 0) {
      context.globalAlpha = overlay.highlightOpacity / 100
      context.fillStyle = overlay.highlightColor
      context.fillRect(textLeft - padding, baseline - overlay.fontSize * viewport.scale * 0.85 - padding, textWidth + padding * 2, overlay.fontSize * viewport.scale + padding * 2)
    }
    context.fillStyle = overlay.fill
    context.globalAlpha = overlay.opacity / 100
    context.textAlign = overlay.align
    context.textBaseline = 'alphabetic'
    context.shadowColor = colorWithOpacity(overlay.shadowColor, overlay.shadowOpacity)
    context.shadowBlur = overlay.shadowBlur * viewport.scale
    context.shadowOffsetX = overlay.shadowX * viewport.scale
    context.shadowOffsetY = overlay.shadowY * viewport.scale
    if (overlay.outlineWidth > 0) {
      context.strokeStyle = overlay.outlineColor
      context.lineWidth = overlay.outlineWidth * viewport.scale
      context.strokeText(renderedText, textX, baseline)
    }
    context.fillText(renderedText, textX, baseline)
    if (overlay.underline || overlay.strikethrough) {
      context.shadowColor = 'transparent'
      context.strokeStyle = overlay.fill
      context.lineWidth = Math.max(1, overlay.fontSize * viewport.scale * 0.05)
      const lineY = baseline + (overlay.underline ? overlay.fontSize * viewport.scale * 0.08 : -overlay.fontSize * viewport.scale * 0.3)
      context.beginPath()
      context.moveTo(textLeft, lineY)
      context.lineTo(textLeft + textWidth, lineY)
      context.stroke()
    }
    context.restore()
  })
  return {
    preview: canvas.toDataURL('image/png'),
    widthPt: page.view[2] - page.view[0],
    heightPt: page.view[3] - page.view[1],
    widthPx: canvas.width,
    heightPx: canvas.height,
    wasCapped,
  }
}

function inferEmployeeFromPdf(objects: Template['objects']): Employee {
  const text = objects.map((object) => object.value).filter(Boolean)
  const joined = text.join(' ')
  const normalizedDigits = (value: string) => value.replace(/\D/g, '')
  const employeeId = joined.match(/\b\d{6,}\b/)?.[0] || ''
  const phone = joined.match(/\b0\d(?:[\s.-]?\d){8}\b/)?.[0]?.replace(/[.]/g, ' ') || ''
  const position = text.find((value) => /\b(assistant|engineer|designer|manager|director|analyst|specialist|officer|coordinator|supervisor|consultant)\b/i.test(value)) || ''
  const fullName = text.find((value) => /[À-ỹ]/.test(value) && /\p{L}/u.test(value) && value === value.toLocaleUpperCase() && !/\b(ID|PHONE)\b/i.test(value)) || ''
  return {
    PHOTO: '',
    FULL_NAME: fullName,
    POSITION: position,
    EMPLOYEE_ID: employeeId,
    PHONE_NUMBER: phone || normalizedDigits(joined).match(/0\d{9}/)?.[0] || '',
  }
}

function mapPdfFields(objects: Template['objects'], employee: Employee): Record<Field, string> {
  const findText = (predicate: (value: string) => boolean) => objects.find((object) => predicate(object.value))?.id || ''
  return {
    FULL_NAME: findText((value) => value === employee.FULL_NAME),
    POSITION: findText((value) => value === employee.POSITION),
    EMPLOYEE_ID: findText((value) => Boolean(employee.EMPLOYEE_ID) && value.replace(/\D/g, '') === employee.EMPLOYEE_ID),
    PHONE_NUMBER: findText((value) => Boolean(employee.PHONE_NUMBER) && value.replace(/\D/g, '') === employee.PHONE_NUMBER.replace(/\D/g, '')),
  }
}

type LiveTextOverlay = { key: string; employeeField?: Field; value: string; x: number; y: number; width: number; height: number; baseline: number; fontSize: number; fontFamily: string; fontWeight: number; opacity: number; align: TextStyle['align']; fill: string; background: string; italic: boolean; letterSpacing: number; textTransform: TextStyle['textTransform']; underline: boolean; shadowColor: string; shadowOpacity: number; shadowX: number; shadowY: number; shadowBlur: number; outlineColor: string; outlineWidth: number; highlightColor: string; highlightOpacity: number; highlightPadding: number; strikethrough: boolean; verticalAlign: TextStyle['verticalAlign'] }
type TemplateTextEdit = { source: string; value: string; textStyle?: TextStyle }

function createLiveOverlayMarkup(template: Template, employee: Employee, overlays: LiveTextOverlay[], photoZoom: number, photoOffset: { x: number; y: number }, photoAdjustments: PhotoAdjustments, page: number, customFonts: CustomFont[] = [], qrDataUrl = '', qrPlacement = { x: 84, y: 6, size: 12 }) {
  const photoFrame = template.photoFrame?.page === page ? template.photoFrame : undefined
  let photoMarkup = ''
  if (photoFrame && employee.PHOTO && /^data:image\/(png|jpeg);base64,/i.test(employee.PHOTO)) {
    const { x, y, width, height } = photoFrame
    const centerX = x + width / 2
    const centerY = y + height / 2
    const radius = Math.min(width, height) * 0.47
    const escapedPhoto = employee.PHOTO.replace(/&/g, '&amp;').replace(/"/g, '&quot;')
    photoMarkup = `<defs><clipPath id="employee-photo-clip"><circle cx="${centerX}" cy="${centerY}" r="${radius}"/></clipPath>${createPhotoFilterMarkup(photoAdjustments)}</defs><circle cx="${centerX}" cy="${centerY}" r="${Math.min(width, height) / 2}" fill="#fff"/><image href="${escapedPhoto}" x="${x}" y="${y}" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" clip-path="url(#employee-photo-clip)" filter="url(#photo-adjustments)" transform="translate(${centerX + photoOffset.x} ${centerY + photoOffset.y}) scale(${photoZoom}) translate(${-centerX} ${-centerY})"/>`
  }
  const escapeXml = (value: string) => value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[character] || character)
  const textMarkup = overlays.map((overlay) => {
    const text = overlay.employeeField ? formatEmployeeField(overlay.employeeField, overlay.value) : overlay.value
    const renderedText = formatTextWithStyle(text, overlay)
    const textX = overlay.align === 'center' ? overlay.x + overlay.width / 2 : overlay.align === 'right' ? overlay.x + overlay.width - 1 : overlay.x + 1
    const measuredWidth = Math.max(1, renderedText.length * overlay.fontSize * 0.6 + Math.max(0, renderedText.length - 1) * overlay.letterSpacing)
    const highlightWidth = measuredWidth + overlay.highlightPadding * 2
    const highlightX = overlay.align === 'center' ? textX - highlightWidth / 2 : overlay.align === 'right' ? textX - highlightWidth : textX
    const baseline = overlay.verticalAlign === 'top' ? overlay.y + overlay.fontSize : overlay.verticalAlign === 'middle' ? overlay.baseline : overlay.y + overlay.height
    const decoration = [overlay.underline ? 'underline' : '', overlay.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ')
    const highlight = overlay.highlightOpacity > 0 ? `<rect x="${highlightX}" y="${baseline - overlay.fontSize * 0.86 - overlay.highlightPadding}" width="${highlightWidth}" height="${overlay.fontSize + overlay.highlightPadding * 2}" rx="1" fill="${overlay.highlightColor}" fill-opacity="${overlay.highlightOpacity / 100}"/>` : ''
    const shadow = overlay.shadowOpacity > 0 ? ` filter="drop-shadow(${overlay.shadowX}px ${overlay.shadowY}px ${overlay.shadowBlur}px ${colorWithOpacity(overlay.shadowColor, overlay.shadowOpacity)})"` : ''
    const stroke = overlay.outlineWidth > 0 ? ` stroke="${overlay.outlineColor}" stroke-width="${overlay.outlineWidth}" stroke-linejoin="round" paint-order="stroke fill"` : ''
    return `<g><rect x="${overlay.x}" y="${overlay.y}" width="${overlay.width}" height="${overlay.height}" fill="${overlay.background}"/>${highlight}<text x="${textX}" y="${baseline}" text-anchor="${overlay.align === 'center' ? 'middle' : overlay.align === 'right' ? 'end' : 'start'}" dominant-baseline="alphabetic" font-family="${escapeXml(overlay.fontFamily)}" font-size="${overlay.fontSize}" font-weight="${overlay.fontWeight}" font-style="${overlay.italic ? 'italic' : 'normal'}" letter-spacing="${overlay.letterSpacing}" text-decoration="${decoration || 'none'}" fill="${overlay.fill}" fill-opacity="${overlay.opacity / 100}"${stroke}${shadow}>${escapeXml(renderedText)}</text></g>`
  }).join('')
  const qrSize = template.width * qrPlacement.size / 100
  const qrX = Math.min(template.width - qrSize, template.width * qrPlacement.x / 100)
  const qrY = Math.min(template.height - qrSize, template.height * qrPlacement.y / 100)
  const qrMarkup = qrDataUrl.startsWith('data:image/png;base64,') ? `<image href="${qrDataUrl}" x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" preserveAspectRatio="none"/>` : ''
  return `${svgFontFaceMarkup(customFonts)}${photoMarkup}${qrMarkup}${textMarkup}`
}

function createLiveTextOverlays(template: Template, employee: Employee, mapping: Record<Field | 'PHOTO', string>, overrides: Record<string, Partial<TextStyle>>, pageTextValues: Record<string, string>, page: number, autoFit: boolean) {
  if (!isPdfBackedTemplate(template)) return []
  const employeeOverlays = fields.flatMap(({ key }) => {
    const object = template.objects.find((item) => item.id === mapping[key] && item.page === page)
    if (!object?.bounds || !employee[key]) return []
    const { x: originalX, y: originalY, width: originalWidth, height: originalHeight } = object.bounds
    const value = formatEmployeeField(key, employee[key])
    const originalStyle = resolveTextStyle(key, object, overrides)
    const style = autoFit ? fitTextStyle(value, originalStyle, originalWidth - 2, originalHeight) : originalStyle
    return [{
      key: object.id,
      employeeField: key,
      value,
      x: Math.max(0, originalX - 1),
      y: Math.max(0, originalY - 1),
      width: originalWidth + 2,
      height: originalHeight + 2,
      baseline: originalY + originalHeight,
      fontSize: style.fontSize,
      fontFamily: style.fontFamily,
      fontWeight: style.fontWeight,
      opacity: style.opacity,
      align: style.align,
      fill: style.color,
      background: object.bounds.background,
      italic: style.italic,
      letterSpacing: style.letterSpacing,
      textTransform: style.textTransform,
      underline: style.underline,
      shadowColor: style.shadowColor,
      shadowOpacity: style.shadowOpacity,
      shadowX: style.shadowX,
      shadowY: style.shadowY,
      shadowBlur: style.shadowBlur,
      outlineColor: style.outlineColor,
      outlineWidth: style.outlineWidth,
      highlightColor: style.highlightColor,
      highlightOpacity: style.highlightOpacity,
      highlightPadding: style.highlightPadding,
      strikethrough: style.strikethrough,
      verticalAlign: style.verticalAlign,
    }]
  })
  const mappedObjectIds = new Set(fields.map(({ key }) => mapping[key]).filter(Boolean))
  const pageOverlays = template.objects.flatMap((object) => {
    if (object.type !== 'text' || object.page !== page || !object.bounds || mappedObjectIds.has(object.id)) return []
    const value = pageTextValues[object.id] ?? object.value
    if (value === object.value && !overrides[object.id] && !autoFit) return []
    const { x, y, width, height } = object.bounds
    const overlayWidth = Math.max(1, width + 4)
    const originalStyle = resolveTextStyle('FULL_NAME', object, overrides, object.id)
    const style = autoFit ? fitTextStyle(value, originalStyle, width, height) : originalStyle
    return [{
      key: object.id,
      value,
      x: Math.max(0, x - 1),
      y: Math.max(0, y - 1),
      width: overlayWidth,
      height: height + 2,
      baseline: y + height,
      fontSize: style.fontSize,
      fontFamily: style.fontFamily,
      fontWeight: style.fontWeight,
      opacity: style.opacity,
      align: style.align,
      fill: style.color,
      background: object.bounds.background,
      italic: style.italic,
      letterSpacing: style.letterSpacing,
      textTransform: style.textTransform,
      underline: style.underline,
      shadowColor: style.shadowColor,
      shadowOpacity: style.shadowOpacity,
      shadowX: style.shadowX,
      shadowY: style.shadowY,
      shadowBlur: style.shadowBlur,
      outlineColor: style.outlineColor,
      outlineWidth: style.outlineWidth,
      highlightColor: style.highlightColor,
      highlightOpacity: style.highlightOpacity,
      highlightPadding: style.highlightPadding,
      strikethrough: style.strikethrough,
      verticalAlign: style.verticalAlign,
    }]
  })
  return [...employeeOverlays, ...pageOverlays]
}

function applyTemplate(template: Template, employee: Employee, mapping: Record<Field | 'PHOTO', string>, textStyleOverrides: Record<string, Partial<TextStyle>>, customFonts: CustomFont[] = [], qrDataUrl = '', qrPlacement = { x: 84, y: 6, size: 12 }, autoFit = false, photoZoom = 1, photoAdjustments: PhotoAdjustments = defaultPhotoAdjustments) {
  const doc = new DOMParser().parseFromString(template.source, 'image/svg+xml')
  fields.forEach(({ key }) => {
    const target = mapping[key]
    if (!target) return
    const node = doc.getElementById(target)
    if (node) {
      const object = template.objects.find((item) => item.id === target)
      const value = formatEmployeeField(key, employee[key])
      const originalStyle = resolveTextStyle(key, object, textStyleOverrides)
      const style = autoFit && object?.bounds ? fitTextStyle(value, originalStyle, object.bounds.width, object.bounds.height) : originalStyle
      node.textContent = formatTextWithStyle(value, style)
      if (textStyleOverrides[key] || autoFit) {
        node.setAttribute('font-family', style.fontFamily)
        node.setAttribute('font-size', String(style.fontSize))
        node.setAttribute('font-weight', String(style.fontWeight))
        node.setAttribute('font-style', style.italic ? 'italic' : 'normal')
        node.setAttribute('fill', style.color)
        node.setAttribute('fill-opacity', String(style.opacity / 100))
        node.setAttribute('text-anchor', style.align === 'center' ? 'middle' : style.align === 'right' ? 'end' : 'start')
        node.setAttribute('letter-spacing', String(style.letterSpacing))
        node.setAttribute('text-decoration', [style.underline ? 'underline' : '', style.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ') || 'none')
        if (style.verticalAlign !== 'middle') node.setAttribute('dominant-baseline', style.verticalAlign === 'top' ? 'hanging' : 'text-after-edge')
        if (style.outlineWidth > 0) {
          node.setAttribute('stroke', style.outlineColor)
          node.setAttribute('stroke-width', String(style.outlineWidth))
          node.setAttribute('stroke-linejoin', 'round')
          node.setAttribute('paint-order', 'stroke fill')
        } else if (textStyleOverrides[key]?.outlineWidth !== undefined) {
          node.removeAttribute('stroke')
          node.removeAttribute('stroke-width')
          node.removeAttribute('stroke-linejoin')
          node.removeAttribute('paint-order')
        }
        if (style.shadowOpacity > 0) node.setAttribute('filter', `drop-shadow(${style.shadowX}px ${style.shadowY}px ${style.shadowBlur}px ${colorWithOpacity(style.shadowColor, style.shadowOpacity)})`)
        else if (textStyleOverrides[key]?.shadowOpacity !== undefined) node.removeAttribute('filter')
        if (style.highlightOpacity > 0 && object?.bounds) {
          const highlight = doc.createElementNS('http://www.w3.org/2000/svg', 'rect')
          highlight.setAttribute('x', String(object.bounds.x - style.highlightPadding))
          highlight.setAttribute('y', String(object.bounds.y - style.highlightPadding))
          highlight.setAttribute('width', String(object.bounds.width + style.highlightPadding * 2))
          highlight.setAttribute('height', String(object.bounds.height + style.highlightPadding * 2))
          highlight.setAttribute('rx', '1')
          highlight.setAttribute('fill', style.highlightColor)
          highlight.setAttribute('fill-opacity', String(style.highlightOpacity / 100))
          node.parentNode?.insertBefore(highlight, node)
        }
      }
    }
  })
  if (mapping.PHOTO && employee.PHOTO) {
    const image = doc.getElementById(mapping.PHOTO)
    if (image?.tagName.toLowerCase() === 'image' && /^data:image\/(png|jpeg);base64,/i.test(employee.PHOTO)) {
      image.setAttribute('href', employee.PHOTO)
      image.removeAttribute('xlink:href')
      const style = image.getAttribute('style')?.split(';').filter((rule) => rule.trim() && rule.split(':', 1)[0].trim().toLowerCase() !== 'filter') || []
      style.push(`filter: brightness(${photoAdjustments.brightness}%) contrast(${photoAdjustments.contrast}%) saturate(${photoAdjustments.saturation}%)`)
      image.setAttribute('style', style.join(';'))
      const x = Number.parseFloat(image.getAttribute('x') || '0')
      const y = Number.parseFloat(image.getAttribute('y') || '0')
      const width = Number.parseFloat(image.getAttribute('width') || '0')
      const height = Number.parseFloat(image.getAttribute('height') || '0')
      if (photoZoom !== 1 && width > 0 && height > 0) {
        const centerX = x + width / 2
        const centerY = y + height / 2
        const zoomTransform = `translate(${centerX} ${centerY}) scale(${photoZoom}) translate(${-centerX} ${-centerY})`
        image.setAttribute('transform', [image.getAttribute('transform'), zoomTransform].filter(Boolean).join(' '))
      }
    }
  }
  if (customFonts.length) {
    const defs = doc.createElementNS('http://www.w3.org/2000/svg', 'defs')
    const styleElement = doc.createElementNS('http://www.w3.org/2000/svg', 'style')
    styleElement.textContent = customFonts.map(({ family, dataUrl }) => `@font-face{font-family:"${family}";src:url("${dataUrl}")}`).join('')
    defs.appendChild(styleElement)
    doc.documentElement.insertBefore(defs, doc.documentElement.firstChild)
  }
  if (qrDataUrl.startsWith('data:image/png;base64,')) {
    const qrSize = template.width * qrPlacement.size / 100
    const qrImage = doc.createElementNS('http://www.w3.org/2000/svg', 'image')
    qrImage.setAttribute('href', qrDataUrl)
    qrImage.setAttribute('x', String(Math.min(template.width - qrSize, template.width * qrPlacement.x / 100)))
    qrImage.setAttribute('y', String(Math.min(template.height - qrSize, template.height * qrPlacement.y / 100)))
    qrImage.setAttribute('width', String(qrSize))
    qrImage.setAttribute('height', String(qrSize))
    qrImage.setAttribute('preserveAspectRatio', 'none')
    doc.documentElement.appendChild(qrImage)
  }
  return new XMLSerializer().serializeToString(doc.documentElement)
}

function TypographyEditor({ fieldLabel, style, customFonts, onFontUpload, onChange, onReset }: { fieldLabel: string; style: TextStyle; customFonts: CustomFont[]; onFontUpload: (event: ChangeEvent<HTMLInputElement>) => void; onChange: (style: Partial<TextStyle>) => void; onReset: () => void }) {
  return (
    <details className="typography-editor">
      <summary>Customize typography</summary>
      <div className="typography-controls">
        <label>Font<select aria-label={`${fieldLabel} font`} value={style.fontFamily} onChange={(event) => onChange({ fontFamily: event.target.value })}>{!fontChoices.includes(style.fontFamily) && !customFonts.some((font) => font.family === style.fontFamily) && <option value={style.fontFamily}>{style.fontFamily} (template)</option>}{fontChoices.map((font) => <option value={font} key={font}>{font.split(',')[0]}</option>)}{customFonts.map((font) => <option value={font.family} key={font.family}>{font.family} (custom)</option>)}</select></label>
        <label className="typography-font-upload">Upload font<input aria-label={`${fieldLabel} upload custom font`} type="file" accept=".woff,.woff2,.ttf,.otf,font/woff,font/woff2,font/ttf,font/otf" onChange={onFontUpload} /></label>
        <label>Size<input aria-label={`${fieldLabel} font size`} type="number" min="1" max="300" value={style.fontSize} onChange={(event) => { const size = Number(event.target.value); if (Number.isFinite(size) && size >= 1 && size <= 300) onChange({ fontSize: size }) }} /></label>
        <label>Color<input aria-label={`${fieldLabel} font color`} type="color" value={/^#[0-9a-f]{6}$/i.test(style.color) ? style.color : '#27342f'} onChange={(event) => onChange({ color: event.target.value })} /></label>
        <label>Align<select aria-label={`${fieldLabel} alignment`} value={style.align} onChange={(event) => { const align = event.target.value; if (align === 'left' || align === 'center' || align === 'right') onChange({ align }) }}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select></label>
        <label>Letter spacing<input aria-label={`${fieldLabel} letter spacing`} type="number" min="-10" max="30" step="0.1" value={style.letterSpacing} onChange={(event) => onChange({ letterSpacing: Number(event.target.value) })} /></label>
        <label>Line height<input aria-label={`${fieldLabel} line height`} type="number" min="0.7" max="3" step="0.05" value={style.lineHeight} onChange={(event) => onChange({ lineHeight: Number(event.target.value) })} /></label>
        <label>Text case<select aria-label={`${fieldLabel} text case`} value={style.textTransform} onChange={(event) => { const textTransform = event.target.value; if (textTransform === 'none' || textTransform === 'uppercase' || textTransform === 'lowercase' || textTransform === 'capitalize') onChange({ textTransform }) }}><option value="none">As entered</option><option value="uppercase">UPPERCASE</option><option value="lowercase">lowercase</option><option value="capitalize">Title Case</option></select></label>
        <label className="typography-toggle"><input type="checkbox" checked={style.bold} onChange={(event) => onChange({ bold: event.target.checked, fontWeight: event.target.checked ? 700 : 400 })} /> Bold</label>
        <label className="typography-toggle"><input type="checkbox" checked={style.italic} onChange={(event) => onChange({ italic: event.target.checked })} /> Italic</label>
        <label className="typography-toggle"><input type="checkbox" checked={style.underline} onChange={(event) => onChange({ underline: event.target.checked })} /> Underline</label>
        <details className="typography-advanced">
          <summary>Advanced options</summary>
          <div className="typography-advanced-controls">
            <label>Font weight<select aria-label={`${fieldLabel} font weight`} value={style.fontWeight} onChange={(event) => { const fontWeight = Number(event.target.value); if (fontWeight >= 100 && fontWeight <= 900) onChange({ fontWeight, bold: fontWeight >= 600 }) }}><option value={100}>Thin</option><option value={200}>Extra light</option><option value={300}>Light</option><option value={400}>Regular</option><option value={500}>Medium</option><option value={600}>Semi bold</option><option value={700}>Bold</option><option value={800}>Extra bold</option><option value={900}>Black</option></select></label>
            <label>Opacity <span>{style.opacity}%</span><input aria-label={`${fieldLabel} text opacity`} type="range" min="10" max="100" step="5" value={style.opacity} onChange={(event) => onChange({ opacity: Number(event.target.value) })} /></label>
            <label>Shadow color<input aria-label={`${fieldLabel} shadow color`} type="color" value={style.shadowColor} onChange={(event) => onChange({ shadowColor: event.target.value })} /></label>
            <label>Shadow opacity <span>{style.shadowOpacity}%</span><input aria-label={`${fieldLabel} shadow opacity`} type="range" min="0" max="100" value={style.shadowOpacity} onChange={(event) => onChange({ shadowOpacity: Number(event.target.value) })} /></label>
            <label>Shadow horizontal <span>{style.shadowX}px</span><input aria-label={`${fieldLabel} shadow horizontal offset`} type="range" min="-12" max="12" value={style.shadowX} onChange={(event) => onChange({ shadowX: Number(event.target.value) })} /></label>
            <label>Shadow vertical <span>{style.shadowY}px</span><input aria-label={`${fieldLabel} shadow vertical offset`} type="range" min="-12" max="12" value={style.shadowY} onChange={(event) => onChange({ shadowY: Number(event.target.value) })} /></label>
            <label>Shadow blur <span>{style.shadowBlur}px</span><input aria-label={`${fieldLabel} shadow blur`} type="range" min="0" max="20" value={style.shadowBlur} onChange={(event) => onChange({ shadowBlur: Number(event.target.value) })} /></label>
            <label>Outline color<input aria-label={`${fieldLabel} outline color`} type="color" value={style.outlineColor} onChange={(event) => onChange({ outlineColor: event.target.value })} /></label>
            <label>Outline width <span>{style.outlineWidth}px</span><input aria-label={`${fieldLabel} outline width`} type="range" min="0" max="8" step="0.5" value={style.outlineWidth} onChange={(event) => onChange({ outlineWidth: Number(event.target.value) })} /></label>
            <label>Highlight color<input aria-label={`${fieldLabel} highlight color`} type="color" value={style.highlightColor} onChange={(event) => onChange({ highlightColor: event.target.value })} /></label>
            <label>Highlight opacity <span>{style.highlightOpacity}%</span><input aria-label={`${fieldLabel} highlight opacity`} type="range" min="0" max="100" value={style.highlightOpacity} onChange={(event) => onChange({ highlightOpacity: Number(event.target.value) })} /></label>
            <label>Highlight padding <span>{style.highlightPadding}px</span><input aria-label={`${fieldLabel} highlight padding`} type="range" min="0" max="16" value={style.highlightPadding} onChange={(event) => onChange({ highlightPadding: Number(event.target.value) })} /></label>
            <label>Vertical alignment<select aria-label={`${fieldLabel} vertical alignment`} value={style.verticalAlign} onChange={(event) => { const verticalAlign = event.target.value; if (verticalAlign === 'top' || verticalAlign === 'middle' || verticalAlign === 'bottom') onChange({ verticalAlign }) }}><option value="top">Top</option><option value="middle">Middle</option><option value="bottom">Bottom</option></select></label>
            <label className="typography-toggle"><input aria-label={`${fieldLabel} strikethrough`} type="checkbox" checked={style.strikethrough} onChange={(event) => onChange({ strikethrough: event.target.checked })} /> Strikethrough</label>
          </div>
        </details>
        <button type="button" className="typography-reset" onClick={onReset}>Reset style</button>
      </div>
    </details>
  )
}

function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}

async function parseXlsx(file: File): Promise<Record<string, unknown>[]> {
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(await file.arrayBuffer())
  const readXml = async (name: string) => {
    const entry = zip.file(name)
    if (!entry) return null
    const document = new DOMParser().parseFromString(await entry.async('text'), 'application/xml')
    if (document.querySelector('parsererror')) throw new Error('The XLSX workbook contains invalid XML.')
    return document
  }
  const workbook = await readXml('xl/workbook.xml')
  const relationships = await readXml('xl/_rels/workbook.xml.rels')
  if (!workbook || !relationships) throw new Error('This is not a valid XLSX workbook.')
  const sheet = workbook.getElementsByTagName('sheet')[0]
  const relationId = sheet?.getAttribute('r:id')
  const relation = [...relationships.getElementsByTagName('Relationship')].find((item) => item.getAttribute('Id') === relationId)
  if (!relation) throw new Error('The workbook has no readable worksheet.')
  const target = relation.getAttribute('Target') || ''
  const worksheetPath = target.startsWith('/') ? target.slice(1) : `xl/${target}`
  const normalizedPath = worksheetPath.split('/').reduce<string[]>((parts, segment) => {
    if (segment === '..') parts.pop()
    else if (segment && segment !== '.') parts.push(segment)
    return parts
  }, []).join('/')
  const worksheet = await readXml(normalizedPath)
  if (!worksheet) throw new Error('The first worksheet is missing.')
  const sharedDocument = await readXml('xl/sharedStrings.xml')
  const sharedStrings = sharedDocument ? [...sharedDocument.getElementsByTagName('si')].map((item) => [...item.getElementsByTagName('t')].map((text) => text.textContent || '').join('')) : []
  const rows = [...worksheet.getElementsByTagName('row')].map((row) => {
    const cells = new Map<number, string>()
    for (const cell of [...row.getElementsByTagName('c')]) {
      const reference = cell.getAttribute('r') || ''
      const letters = reference.match(/^[A-Z]+/i)?.[0].toUpperCase() || ''
      const column = [...letters].reduce((number, letter) => number * 26 + letter.charCodeAt(0) - 64, 0) - 1
      const type = cell.getAttribute('t')
      const value = type === 'inlineStr'
        ? [...cell.getElementsByTagName('t')].map((text) => text.textContent || '').join('')
        : cell.getElementsByTagName('v')[0]?.textContent || ''
      cells.set(column, type === 's' ? sharedStrings[Number(value)] || '' : value)
    }
    return cells
  })
  const headerRow = rows.shift()
  if (!headerRow) throw new Error('The worksheet is empty.')
  const headers = [...headerRow.entries()].map(([index, value]) => [index, value.trim().toUpperCase()] as const).filter(([, value]) => value)
  return rows.map((row) => Object.fromEntries(headers.map(([index, header]) => [header, row.get(index) || '']))).filter((row) => Object.values(row).some(Boolean))
}

function App() {
  const [employee, setEmployee] = useState<Employee>(initialEmployee)
  const [employees, setEmployees] = useState<Employee[]>(sampleRows)
  const [template, setTemplate] = useState<Template | null>(null)
  const [currentTemplateId, setCurrentTemplateId] = useState('')
  const [mapping, setMapping] = useState<Record<Field | 'PHOTO', string>>({ PHOTO: '', FULL_NAME: '', POSITION: '', EMPLOYEE_ID: '', PHONE_NUMBER: '' })
  const [textStyleOverrides, setTextStyleOverrides] = useState<Record<string, Partial<TextStyle>>>({})
  const [photoZoom, setPhotoZoom] = useState(1)
  const [photoOffset, setPhotoOffset] = useState({ x: 0, y: 0 })
  const [photoAdjustments, setPhotoAdjustments] = useState<PhotoAdjustments>(defaultPhotoAdjustments)
  const [photoCropCircle, setPhotoCropCircle] = useState(false)
  const [sourcePhoto, setSourcePhoto] = useState('')
  const [sourcePhotoZoom, setSourcePhotoZoom] = useState(1)
  const [sourcePhotoOffset, setSourcePhotoOffset] = useState({ x: 0, y: 0 })
  const [sourcePhotoScaleX, setSourcePhotoScaleX] = useState(1)
  const [sourcePhotoScaleY, setSourcePhotoScaleY] = useState(1)
  const [exportScale, setExportScale] = useState(2)
  const [isDragging, setIsDragging] = useState(false)
  const [dark, setDark] = useState(false)
  const [zoom, setZoom] = useState(100)
  const [notice, setNotice] = useState('')
  const [exporting, setExporting] = useState(false)
  const [history, setHistory] = useState<string[]>([])
  const [exportRecords, setExportRecords] = useState<ExportRecord[]>([])
  const [storedTemplates, setStoredTemplates] = useState<StoredTemplate[]>([])
  const [activeNav, setActiveNav] = useState('Employee editor')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [openPanel, setOpenPanel] = useState<'help' | 'notifications' | 'employee-options' | 'preview-options' | null>(null)
  const [showOriginal, setShowOriginal] = useState(false)
  const [previewPage, setPreviewPage] = useState(1)
  const [pageTextValues, setPageTextValues] = useState<Record<string, string>>({})
  const [customFonts, setCustomFonts] = useState<CustomFont[]>([])
  const [includeQrCode, setIncludeQrCode] = useState(false)
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('')
  const [qrX, setQrX] = useState(84)
  const [qrY, setQrY] = useState(6)
  const [qrSize, setQrSize] = useState(12)
  const [autoFitText, setAutoFitText] = useState(false)
  const [showGridGuides, setShowGridGuides] = useState(false)
  const [showSafeArea, setShowSafeArea] = useState(false)
  const [safeAreaInset, setSafeAreaInset] = useState(6)
  const [printColumns, setPrintColumns] = useState(2)
  const [printSheetUrls, setPrintSheetUrls] = useState<string[]>([])
  const [printingSheet, setPrintingSheet] = useState(false)
  const [cardPrintUrls, setCardPrintUrls] = useState<string[]>([])
  const [printingCardSides, setPrintingCardSides] = useState(false)
  const [brandPresets, setBrandPresets] = useState<BrandPreset[]>([])
  const [brandPresetsLoaded, setBrandPresetsLoaded] = useState(false)
  const [selectedBrandPreset, setSelectedBrandPreset] = useState('')
  const [brandPresetName, setBrandPresetName] = useState('')
  const [editorHistoryVersion, setEditorHistoryVersion] = useState(0)
  const [search, setSearch] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const photoInput = useRef<HTMLInputElement>(null)
  const bulkPhotoInput = useRef<HTMLInputElement>(null)
  const sourcePhotoEditor = useRef<HTMLDivElement>(null)
  const csvInput = useRef<HTMLInputElement>(null)
  const printUrlsRef = useRef<string[]>([])
  const cardPrintUrlsRef = useRef<string[]>([])
  const applyingHistoryRef = useRef(false)
  const undoActionRef = useRef<() => void>(() => {})
  const redoActionRef = useRef<() => void>(() => {})
  const printCardActionRef = useRef<() => void>(() => {})
  const editorHistoryRef = useRef<EditorHistory>({
    present: { employee, mapping, pageTextValues, textStyleOverrides },
    past: [],
    future: [],
  })
  const canUndoEdit = useMemo(() => editorHistoryVersion >= 0 && editorHistoryRef.current.past.length > 0, [editorHistoryVersion])
  const canRedoEdit = useMemo(() => editorHistoryVersion >= 0 && editorHistoryRef.current.future.length > 0, [editorHistoryVersion])
  const photo = employee.PHOTO
  const previewSvg = useMemo(() => template ? applyTemplate(template, employee, mapping, textStyleOverrides, customFonts, includeQrCode ? qrCodeDataUrl : '', { x: qrX, y: qrY, size: qrSize }, autoFitText, photoZoom, photoAdjustments) : '', [template, employee, mapping, textStyleOverrides, customFonts, includeQrCode, qrCodeDataUrl, qrX, qrY, qrSize, autoFitText, photoZoom, photoAdjustments])
  const previewEmployee = showOriginal ? initialEmployee : employee
  const liveTextOverlays = useMemo(
    () => template ? createLiveTextOverlays(template, employee, mapping, textStyleOverrides, pageTextValues, previewPage, autoFitText) : [],
    [autoFitText, employee, mapping, pageTextValues, previewPage, template, textStyleOverrides],
  )
  const textOverflowWarnings = useMemo(() => {
    const warnings: string[] = []
    fields.forEach(({ key, label }) => {
      if (!employee[key]) return
      const object = template?.objects.find((item) => item.id === mapping[key] && (!isPdfBackedTemplate(template) || item.page === previewPage))
      if (isPdfBackedTemplate(template) && !object) return
      const originalStyle = resolveTextStyle(key, object, textStyleOverrides)
      const text = formatEmployeeField(key, employee[key])
      const width = object?.bounds?.width ?? (key === 'PHONE_NUMBER' || key === 'EMPLOYEE_ID' ? 82 : 180)
      const height = object?.bounds?.height ?? originalStyle.fontSize * originalStyle.lineHeight
      const style = autoFitText ? fitTextStyle(text, originalStyle, width, height) : originalStyle
      if (textOverflowsBounds(text, style, width, height)) warnings.push(label)
    })
    if (isPdfBackedTemplate(template)) {
      template.objects.filter((object) => object.type === 'text' && object.page === previewPage && object.bounds && !fields.some(({ key }) => mapping[key] === object.id)).forEach((object) => {
        const text = pageTextValues[object.id] ?? object.value
        const originalStyle = resolveTextStyle('FULL_NAME', object, textStyleOverrides, object.id)
        const style = autoFitText ? fitTextStyle(text, originalStyle, object.bounds!.width, object.bounds!.height) : originalStyle
        if (textOverflowsBounds(text, style, object.bounds!.width, object.bounds!.height)) warnings.push(object.label || 'Template text')
      })
    }
    return warnings
  }, [autoFitText, employee, mapping, pageTextValues, previewPage, template, textStyleOverrides])
  const pageTextFields = isPdfBackedTemplate(template)
    ? template.objects.filter((object) => object.type === 'text' && object.page === previewPage && object.bounds && !fields.some(({ key }) => mapping[key] === object.id))
    : []
  const customTextEdits: TemplateTextEdit[] = template?.kind === 'AI'
    ? template.objects.flatMap((object) => {
      if (object.type !== 'text' || !object.bounds || fields.some(({ key }) => mapping[key] === object.id)) return []
      const value = pageTextValues[object.id] ?? object.value
      const originalStyle = resolveTextStyle('FULL_NAME', object, textStyleOverrides, object.id)
      const textStyle = textStyleOverrides[object.id] || autoFitText ? (autoFitText ? fitTextStyle(value, originalStyle, object.bounds.width, object.bounds.height) : originalStyle) : undefined
      return value === object.value && !textStyle ? [] : [{ source: object.value, value, ...(textStyle ? { textStyle } : {}) }]
    })
    : []
  const illustratorTextStyles = Object.fromEntries(fields.flatMap(({ key }) => {
    const object = template?.objects.find((item) => item.id === mapping[key])
    if (!textStyleOverrides[key] && !autoFitText) return []
    const text = formatEmployeeField(key, employee[key])
    const originalStyle = resolveTextStyle(key, object, textStyleOverrides)
    const style = autoFitText && object?.bounds ? fitTextStyle(text, originalStyle, object.bounds.width, object.bounds.height) : originalStyle
    return [[key, style]]
  })) as Partial<Record<Field, TextStyle>>

  useEffect(() => {
    const snapshot = { employee, mapping, pageTextValues, textStyleOverrides }
    const editorHistory = editorHistoryRef.current
    if (applyingHistoryRef.current) {
      applyingHistoryRef.current = false
      editorHistory.present = snapshot
      setEditorHistoryVersion((version) => version + 1)
      return
    }
    if (editorHistory.present.employee === employee && editorHistory.present.mapping === mapping && editorHistory.present.pageTextValues === pageTextValues && editorHistory.present.textStyleOverrides === textStyleOverrides) return
    editorHistory.past.push(editorHistory.present)
    if (editorHistory.past.length > 50) editorHistory.past.shift()
    editorHistory.future = []
    editorHistory.present = snapshot
    setEditorHistoryVersion((version) => version + 1)
  }, [employee, mapping, pageTextValues, textStyleOverrides])

  useEffect(() => {
    if (!includeQrCode) {
      setQrCodeDataUrl('')
      return
    }
    let active = true
    void makeEmployeeQr(employee).then((dataUrl) => {
      if (active) setQrCodeDataUrl(dataUrl)
    }).catch((error: unknown) => {
      if (active) setNotice(`Could not create employee QR code: ${error instanceof Error ? error.message : 'QR generation failed.'}`)
    })
    return () => { active = false }
  }, [employee, includeQrCode])

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem('fieldnotes-brand-presets')
      if (saved) {
        const parsed = JSON.parse(saved) as unknown
        if (!Array.isArray(parsed) || parsed.some((preset) => !preset || typeof preset.id !== 'string' || typeof preset.name !== 'string' || !preset.styles || typeof preset.styles !== 'object')) throw new Error('Saved typography presets have an invalid format.')
        setBrandPresets(parsed as BrandPreset[])
      }
      setBrandPresetsLoaded(true)
    } catch (error) {
      setNotice(`Could not load saved typography presets: ${error instanceof Error ? error.message : 'browser storage is unavailable.'}`)
    }
  }, [])

  useEffect(() => {
    if (!brandPresetsLoaded) return
    try {
      if (brandPresets.length) window.localStorage.setItem('fieldnotes-brand-presets', JSON.stringify(brandPresets))
      else window.localStorage.removeItem('fieldnotes-brand-presets')
    } catch (error) {
      setNotice(`Could not save typography presets in this browser: ${error instanceof Error ? error.message : 'browser storage is unavailable.'}`)
    }
  }, [brandPresets, brandPresetsLoaded])

  useEffect(() => {
    if (!printingSheet || !printSheetUrls.length) return
    let active = true
    const finishPrint = () => {
      active = false
      setPrintingSheet(false)
      setPrintSheetUrls([])
      printUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
      printUrlsRef.current = []
    }
    window.addEventListener('afterprint', finishPrint, { once: true })
    const printTimer = window.setTimeout(() => {
      const images = [...document.querySelectorAll<HTMLImageElement>('.print-sheet img')]
      void Promise.all(images.map((image) => image.decode())).then(() => {
        if (active) window.print()
      }).catch((error: unknown) => {
        if (!active) return
        setNotice(`Could not prepare a card for printing: ${error instanceof Error ? error.message : 'image decoding failed.'}`)
        finishPrint()
      })
    }, 100)
    return () => {
      active = false
      window.clearTimeout(printTimer)
      window.removeEventListener('afterprint', finishPrint)
    }
  }, [printSheetUrls, printingSheet])

  useEffect(() => {
    if (!printingCardSides || !cardPrintUrls.length) return
    let active = true
    const finishPrint = () => {
      active = false
      setPrintingCardSides(false)
      setCardPrintUrls([])
      cardPrintUrlsRef.current.forEach((url) => URL.revokeObjectURL(url))
      cardPrintUrlsRef.current = []
    }
    window.addEventListener('afterprint', finishPrint, { once: true })
    const printTimer = window.setTimeout(() => {
      const images = [...document.querySelectorAll<HTMLImageElement>('.card-print-pages img')]
      void Promise.all(images.map((image) => image.decode())).then(() => {
        if (active) window.print()
      }).catch((error: unknown) => {
        if (!active) return
        setNotice(`Could not prepare the card sides for printing: ${error instanceof Error ? error.message : 'image decoding failed.'}`)
        finishPrint()
      })
    }, 100)
    return () => {
      active = false
      window.clearTimeout(printTimer)
      window.removeEventListener('afterprint', finishPrint)
    }
  }, [cardPrintUrls, printingCardSides])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(''), 3500)
    return () => window.clearTimeout(timer)
  }, [notice])

  useEffect(() => {
    const handlePrintShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'z') {
        event.preventDefault()
        if (event.shiftKey) redoActionRef.current()
        else undoActionRef.current()
        return
      }
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'y') {
        event.preventDefault()
        redoActionRef.current()
        return
      }
      if (event.key.toLowerCase() !== 'p' || !(event.ctrlKey || event.metaKey) || event.repeat) return
      event.preventDefault()
      printCardActionRef.current()
    }
    window.addEventListener('keydown', handlePrintShortcut)
    return () => window.removeEventListener('keydown', handlePrintShortcut)
  }, [])

  useEffect(() => {
    const pdfLoadingTask = template?.pdfLoadingTask
    return () => {
      if (pdfLoadingTask) void pdfLoadingTask.destroy()
    }
  }, [template?.pdfLoadingTask])

  useEffect(() => {
    void (async () => {
      try {
        const [employeeResponse, exportResponse, templateResponse] = await Promise.all([
          fetch('/api/employees'), fetch('/api/exports'), fetch('/api/templates'),
        ])
        if (employeeResponse.ok) {
          const savedEmployees = await employeeResponse.json() as Employee[]
          if (savedEmployees.length) { setEmployees(savedEmployees); setEmployee(savedEmployees[0]); setSourcePhoto(savedEmployees[0].PHOTO) }
        }
        if (exportResponse.ok) {
          const savedExports = await exportResponse.json() as ExportRecord[]
          setExportRecords(savedExports)
          setHistory(savedExports.slice(0, 8).map((item) => `${new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${item.employee} · ${item.format}`))
        }
        if (templateResponse.ok) {
          const savedTemplates = await templateResponse.json() as StoredTemplate[]
          setStoredTemplates(savedTemplates)
          const latestTemplate = savedTemplates.find((item) => /\.(svg|ai|pdf)$/i.test(item.name))
          if (latestTemplate) {
            const response = await fetch(`/api/templates/${latestTemplate.id}/file`)
            if (response.ok && latestTemplate.name.toLowerCase().endsWith('.svg')) {
              setTemplate(parseTemplate(await response.text(), latestTemplate.name))
              setCurrentTemplateId(latestTemplate.id)
            } else if (response.ok) {
              const analysis = await analyzePdfCompatible(await response.arrayBuffer())
              const parsed: Template = { name: latestTemplate.name, source: '', kind: latestTemplate.name.split('.').pop()!.toUpperCase(), width: analysis.width, height: analysis.height, preview: analysis.preview, pages: analysis.previews, pdfDocument: analysis.pdfDocument, pdfLoadingTask: analysis.pdfLoadingTask, photoFrame: analysis.photoFrame, objects: analysis.objects }
              const detected = inferEmployeeFromPdf(parsed.objects)
              setTemplate(parsed)
              setCurrentTemplateId(latestTemplate.id)
              setMapping((current) => ({ ...current, PHOTO: '', ...mapPdfFields(parsed.objects, detected) }))
              setPreviewPage(1)
              if (detected.FULL_NAME || detected.EMPLOYEE_ID) {
                setEmployee((current) => ({ ...current, ...detected }))
                setEmployees((current) => {
                  const index = current.findIndex((person) => person.EMPLOYEE_ID && person.EMPLOYEE_ID === detected.EMPLOYEE_ID)
                  return index < 0 ? [detected, ...current] : current.map((person, row) => row === index ? { ...person, ...detected } : person)
                })
              }
            }
          }
        }
      } catch (error) {
        setNotice(`Could not restore the saved template preview: ${error instanceof Error ? error.message : 'unknown error'}`)
      }
    })()
  }, [])

  const updateEmployee = (key: keyof Employee, value: string) => setEmployee((current) => ({ ...current, [key]: value }))

  const undoEdit = () => {
    const editorHistory = editorHistoryRef.current
    const previous = editorHistory.past.pop()
    if (!previous) return
    editorHistory.future.push(editorHistory.present)
    editorHistory.present = previous
    applyingHistoryRef.current = true
    setEmployee(previous.employee)
    setMapping(previous.mapping)
    setPageTextValues(previous.pageTextValues)
    setTextStyleOverrides(previous.textStyleOverrides)
    setEditorHistoryVersion((version) => version + 1)
  }
  const redoEdit = () => {
    const editorHistory = editorHistoryRef.current
    const next = editorHistory.future.pop()
    if (!next) return
    editorHistory.past.push(editorHistory.present)
    editorHistory.present = next
    applyingHistoryRef.current = true
    setEmployee(next.employee)
    setMapping(next.mapping)
    setPageTextValues(next.pageTextValues)
    setTextStyleOverrides(next.textStyleOverrides)
    setEditorHistoryVersion((version) => version + 1)
  }
  undoActionRef.current = undoEdit
  redoActionRef.current = redoEdit

  const saveTemplate = async (file: File) => {
    if (file.size > 100 * 1024 * 1024) { setNotice('File exceeds the 100 MB upload limit.'); return }
    const ext = file.name.split('.').pop()?.toLowerCase()
    if (!ext || !['svg', 'ai', 'pdf'].includes(ext)) { setNotice('Choose an SVG, PDF, or AI file.'); return }
    let pdfPreviewLoaded = false
    try {
      if (ext === 'svg') {
        const parsed = parseTemplate(await file.text(), file.name)
        setTemplate(parsed)
        setPageTextValues({})
        setMapping((current) => ({ ...current, PHOTO: parsed.objects.find((o) => o.type === 'image')?.id || '', FULL_NAME: parsed.objects.find((o) => o.type === 'text' && /name|full/i.test(o.label))?.id || '', POSITION: parsed.objects.find((o) => o.type === 'text' && /position|role|title/i.test(o.label))?.id || '', EMPLOYEE_ID: parsed.objects.find((o) => o.type === 'text' && /id|employee/i.test(o.label))?.id || '', PHONE_NUMBER: parsed.objects.find((o) => o.type === 'text' && /phone|mobile/i.test(o.label))?.id || '' }))
      } else {
        let analysis: Awaited<ReturnType<typeof analyzePdfCompatible>> | undefined
        try { analysis = await analyzePdfCompatible(await file.arrayBuffer()) }
        catch (error) {
          if (ext === 'pdf') throw error
        }
        pdfPreviewLoaded = Boolean(analysis?.preview)
        const parsed: Template = {
          name: file.name,
          source: '',
          kind: ext.toUpperCase(),
          width: analysis?.width || 1050,
          height: analysis?.height || 600,
          preview: analysis?.preview,
          pages: analysis?.previews,
          pdfDocument: analysis?.pdfDocument,
          pdfLoadingTask: analysis?.pdfLoadingTask,
          photoFrame: analysis?.photoFrame,
          objects: analysis?.objects || [],
        }
        setTemplate(parsed)
        setPageTextValues({})
        setPreviewPage(1)
        if (analysis?.objects.length) {
          const detected = inferEmployeeFromPdf(parsed.objects)
          setMapping((current) => ({
            ...current,
            PHOTO: '',
            ...mapPdfFields(parsed.objects, detected),
          }))
          if (detected.FULL_NAME || detected.EMPLOYEE_ID) {
            setEmployee((current) => ({ ...current, ...detected }))
            setEmployees((current) => {
              const existing = current.findIndex((person) => person.EMPLOYEE_ID && person.EMPLOYEE_ID === detected.EMPLOYEE_ID)
              if (existing < 0) return [detected, ...current]
              return current.map((person, index) => index === existing ? { ...person, ...detected } : person)
            })
          }
        }
      }
      const body = new FormData(); body.append('template', file)
      let saveError = ''
      setCurrentTemplateId('')
      try {
        const response = await fetch('/api/templates', { method: 'POST', body })
        if (!response.ok) {
          const result = await response.json().catch(() => null) as { error?: string } | null
          throw new Error(result?.error || `Upload failed (${response.status}).`)
        }
        const savedTemplate = await response.json() as StoredTemplate
        setStoredTemplates((current) => [savedTemplate, ...current.filter((item) => item.id !== savedTemplate.id)])
        setCurrentTemplateId(savedTemplate.id)
      } catch (error) {
        saveError = error instanceof Error ? error.message : 'The API is unavailable.'
      }
      setActiveNav('Employee editor')
      if (ext === 'ai') {
        setNotice(saveError
          ? `AI opened for this session only; it was not saved (${saveError}). ${pdfPreviewLoaded ? 'PDF-compatible preview and text were read.' : 'No PDF-compatible preview was found.'} Use the JSX bridge in Illustrator to apply edits to the original.`
          : `AI source saved: ${file.name}.${pdfPreviewLoaded ? ' Preview and text read from its PDF-compatible data.' : ' No PDF-compatible preview was found.'} Change the detected fields, then use the JSX bridge in Illustrator to apply them to the original.`)
      } else if (ext === 'pdf') {
        setNotice(saveError ? `PDF opened for this session only; it was not saved (${saveError}).` : `PDF preview loaded and source saved: ${file.name}.`)
      } else {
        setNotice(saveError
          ? `SVG loaded for this session, but not saved (${saveError}). Map the detected text objects below.`
          : `Loaded and saved ${file.name}. Map the detected text objects below.`)
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not read the template.') }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault(); setIsDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) void saveTemplate(file)
  }

  const importPhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 10 * 1024 * 1024) { setNotice('Use a JPG or PNG smaller than 10 MB.'); return }
    const reader = new FileReader()
    reader.onload = () => {
      const photoData = String(reader.result)
      updateEmployee('PHOTO', photoData)
      setSourcePhoto(photoData)
      setSourcePhotoZoom(1)
      setSourcePhotoOffset({ x: 0, y: 0 })
      setSourcePhotoScaleX(1)
      setSourcePhotoScaleY(1)
      setPhotoZoom(1)
      setPhotoOffset({ x: 0, y: 0 })
      setPhotoAdjustments(defaultPhotoAdjustments)
      setNotice('Photo loaded. Adjust the original in the circular editor below.')
    }
    reader.readAsDataURL(file)
    event.target.value = ''
  }

  const importBulkPhotos = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget
    const files = Array.from(input.files || [])
    if (!files.length) return
    try {
      const loadedFiles = await Promise.all(files.map(async (file) => {
        if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 10 * 1024 * 1024) return { file, dataUrl: '', error: 'unsupported type or over 10 MB' }
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error(`Could not read ${file.name}.`))
          reader.onerror = () => reject(new Error(`Could not read ${file.name}.`))
          reader.readAsDataURL(file)
        })
        return { file, dataUrl, error: '' }
      }))
      const unmatched: string[] = loadedFiles.filter((item) => item.error).map((item) => `${item.file.name} (${item.error})`)
      const photoByIndex = new Map<number, string>()
      for (const item of loadedFiles.filter((loaded) => !loaded.error)) {
        const filename = normalizePhotoMatch(item.file.name.replace(/\.[^.]+$/, ''))
        const idMatches = employees.flatMap((person, index) => {
          const id = normalizePhotoMatch(person.EMPLOYEE_ID)
          return id && (filename === id || filename.startsWith(id)) ? [index] : []
        })
        const nameMatches = idMatches.length ? [] : employees.flatMap((person, index) => {
          const name = normalizePhotoMatch(person.FULL_NAME)
          return name && (filename === name || filename.startsWith(name)) ? [index] : []
        })
        const candidates = idMatches.length ? idMatches : nameMatches
        if (candidates.length !== 1 || photoByIndex.has(candidates[0])) {
          unmatched.push(`${item.file.name} (${candidates.length > 1 ? 'ambiguous match' : candidates.length === 1 ? 'duplicate photo for employee' : 'no ID/name match'})`)
          continue
        }
        photoByIndex.set(candidates[0], item.dataUrl)
      }
      if (!photoByIndex.size) {
        setNotice(`No photos matched the roster. Name each file with a unique employee ID or full name.${unmatched.length ? ` ${unmatched.slice(0, 3).join('; ')}` : ''}`)
        return
      }
      const updatedEmployees = employees.map((person, index) => photoByIndex.has(index) ? { ...person, PHOTO: photoByIndex.get(index)! } : person)
      setEmployees(updatedEmployees)
      const selectedIndex = employees.findIndex((person) => person.EMPLOYEE_ID && person.EMPLOYEE_ID === employee.EMPLOYEE_ID)
      const selectedPhoto = selectedIndex >= 0 ? photoByIndex.get(selectedIndex) : undefined
      if (selectedPhoto) {
        setEmployee((current) => ({ ...current, PHOTO: selectedPhoto }))
        setSourcePhoto(selectedPhoto)
        setSourcePhotoZoom(1)
        setSourcePhotoOffset({ x: 0, y: 0 })
        setSourcePhotoScaleX(1)
        setSourcePhotoScaleY(1)
      }
      const saveResults = await Promise.allSettled(updatedEmployees.filter((_, index) => photoByIndex.has(index)).map(async (person) => {
        const response = await fetch('/api/employees', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(person) })
        if (!response.ok) throw new Error(`Save failed for ${person.EMPLOYEE_ID || person.FULL_NAME} (${response.status}).`)
      }))
      const saveFailures = saveResults.filter((result) => result.status === 'rejected').length
      const matched = photoByIndex.size
      setNotice(`${matched} photo${matched === 1 ? '' : 's'} matched and updated.${unmatched.length ? ` ${unmatched.length} file${unmatched.length === 1 ? '' : 's'} skipped.` : ''}${saveFailures ? ` ${saveFailures} record${saveFailures === 1 ? '' : 's'} could not be saved to the workspace.` : ''}`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not match the selected photos.')
    } finally {
      input.value = ''
    }
  }

  const importCustomFont = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      if (!/\.(woff2?|ttf|otf)$/i.test(file.name) || file.size > 5 * 1024 * 1024) throw new Error('Choose a WOFF, WOFF2, TTF, or OTF font smaller than 5 MB.')
      const baseFamily = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 40) || 'Custom Font'
      let family = baseFamily
      let suffix = 2
      while (customFonts.some((font) => font.family === family)) family = `${baseFamily} ${suffix++}`
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the font file.'))
        reader.onerror = () => reject(new Error('Could not read the font file.'))
        reader.readAsDataURL(file)
      })
      const face = new FontFace(family, `url(${dataUrl})`)
      await face.load()
      document.fonts.add(face)
      setCustomFonts((current) => [...current, { family, dataUrl }])
      setNotice(`Font "${family}" loaded for this session.`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not load the font.')
    } finally {
      event.target.value = ''
    }
  }

  const saveBrandPreset = () => {
    const name = brandPresetName.trim()
    if (!name) { setNotice('Enter a name for this typography preset.'); return }
    const selected = brandPresets.find((preset) => preset.id === selectedBrandPreset)
    const duplicate = brandPresets.find((preset) => preset.name.toLocaleLowerCase() === name.toLocaleLowerCase() && preset.id !== selected?.id)
    if (duplicate) { setNotice('A preset with that name already exists. Choose it to update or use another name.'); return }
    const styles = Object.fromEntries(fields.map(({ key }) => [key, resolveTextStyle(key, template?.objects.find((object) => object.id === mapping[key]), textStyleOverrides)])) as Record<Field, Partial<TextStyle>>
    const preset: BrandPreset = { id: selected?.id || crypto.randomUUID(), name, styles }
    setBrandPresets((current) => selected ? current.map((item) => item.id === selected.id ? preset : item) : [...current, preset])
    setSelectedBrandPreset(preset.id)
    setBrandPresetName(name)
    setNotice(`Typography preset "${name}" saved in this browser.`)
  }

  const applyBrandPreset = () => {
    const preset = brandPresets.find((item) => item.id === selectedBrandPreset)
    if (!preset) { setNotice('Select a typography preset to apply.'); return }
    setTextStyleOverrides((current) => {
      const next = { ...current }
      fields.forEach(({ key }) => { delete next[key] })
      return { ...next, ...preset.styles }
    })
    setBrandPresetName(preset.name)
    setNotice(`Typography preset "${preset.name}" applied to employee fields.`)
  }

  const deleteBrandPreset = () => {
    const preset = brandPresets.find((item) => item.id === selectedBrandPreset)
    if (!preset) return
    setBrandPresets((current) => current.filter((item) => item.id !== preset.id))
    setSelectedBrandPreset('')
    setBrandPresetName('')
    setNotice(`Typography preset "${preset.name}" removed from this browser.`)
  }

  const applySourcePhotoCrop = async () => {
    if (!sourcePhoto) return
    try {
      const image = new Image()
      image.src = sourcePhoto
      await new Promise<void>((resolve, reject) => {
        image.onload = () => resolve()
        image.onerror = () => reject(new Error('The uploaded photo could not be opened.'))
      })
      const size = 1024
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Could not create the photo crop canvas.')
      const scale = Math.min(size / image.naturalWidth, size / image.naturalHeight) * sourcePhotoZoom
      const width = image.naturalWidth * scale * sourcePhotoScaleX
      const height = image.naturalHeight * scale * sourcePhotoScaleY
      const offsetX = sourcePhotoOffset.x * size / sourcePhotoFrameSize
      const offsetY = sourcePhotoOffset.y * size / sourcePhotoFrameSize
      context.save()
      context.beginPath()
      context.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
      context.clip()
      context.filter = `brightness(${photoAdjustments.brightness}%) contrast(${photoAdjustments.contrast}%) saturate(${photoAdjustments.saturation}%)`
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      context.drawImage(image, (size - width) / 2 + offsetX, (size - height) / 2 + offsetY, width, height)
      context.restore()
      updateEmployee('PHOTO', canvas.toDataURL('image/png'))
      setPhotoZoom(1)
      setPhotoOffset({ x: 0, y: 0 })
      setPhotoAdjustments(defaultPhotoAdjustments)
      setPhotoCropCircle(true)
      setNotice('Circular crop applied to the photo. Save changes to keep it in this employee record.')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Could not apply the circular photo crop.')
    }
  }

  const importRoster = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    try {
      let rows: Record<string, unknown>[]
      if (file.name.toLowerCase().endsWith('.csv')) {
        const Papa = (await import('papaparse')).default
        const parsed = Papa.parse<Record<string, unknown>>(await file.text(), { header: true, skipEmptyLines: true })
        if (parsed.errors.length) throw new Error(parsed.errors[0].message)
        rows = parsed.data
      } else {
        rows = await parseXlsx(file)
      }
      let skippedPhotoCount = 0
      const normalized = rows.map((row) => {
        const values = Object.fromEntries(Object.entries(row).map(([key, value]) => [key.toUpperCase().trim(), String(value ?? '')]))
        const importedPhoto = values.PHOTO || ''
        const photo = importedPhoto.length <= 14 * 1024 * 1024 && /^data:image\/(png|jpeg);base64,/i.test(importedPhoto) ? importedPhoto : ''
        if (importedPhoto && !photo) skippedPhotoCount++
        return { PHOTO: photo, FULL_NAME: values.FULL_NAME || '', POSITION: values.POSITION || '', EMPLOYEE_ID: values.EMPLOYEE_ID || '', PHONE_NUMBER: values.PHONE_NUMBER || '' }
      }).filter((row) => row.FULL_NAME || row.EMPLOYEE_ID)
      if (!normalized.length) throw new Error('No employees found. Expected PHOTO, FULL_NAME, POSITION, EMPLOYEE_ID, PHONE_NUMBER columns.')
      setEmployees(normalized)
      selectEmployee(normalized[0])
      try {
        const response = await fetch('/api/employees/bulk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(normalized) })
        if (!response.ok) {
          const result = await response.json().catch(() => null) as { error?: string } | null
          throw new Error(result?.error || `Save failed (${response.status}).`)
        }
        setNotice(`${normalized.length} employees imported and saved.${skippedPhotoCount ? ` ${skippedPhotoCount} invalid or unsupported photo value${skippedPhotoCount === 1 ? ' was' : 's were'} skipped; use PNG/JPEG data URLs.` : ''}`)
      } catch (error) {
        setNotice(`${normalized.length} employees imported for this session, but not saved to the workspace: ${error instanceof Error ? error.message : 'API unavailable.'}`)
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Could not read this spreadsheet.') }
    event.target.value = ''
  }

  const exportRoster = async () => {
    if (!employees.length) { setNotice('There are no employees to export.'); return }
    try {
      const Papa = (await import('papaparse')).default
      const columns: (keyof Employee)[] = ['PHOTO', 'FULL_NAME', 'POSITION', 'EMPLOYEE_ID', 'PHONE_NUMBER']
      const csv = Papa.unparse({
        fields: columns,
        data: employees.map((person) => columns.map((column) => person[column])),
      }, { escapeFormulae: true })
      const date = new Date().toISOString().slice(0, 10)
      downloadBlob(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }), `employee-roster-${date}.csv`)
      setNotice(`${employees.length} employees exported to CSV.`)
    } catch (error) {
      setNotice(`Could not export roster: ${error instanceof Error ? error.message : 'CSV generation failed.'}`)
    }
  }

  const saveChanges = async () => {
    const savedEmployee = { ...employee, FULL_NAME: formatVietnameseUppercase(employee.FULL_NAME), POSITION: formatVietnameseUppercase(employee.POSITION) }
    setEmployee(savedEmployee)
    setEmployees((current) => {
      const index = current.findIndex((person) => person.EMPLOYEE_ID && person.EMPLOYEE_ID === savedEmployee.EMPLOYEE_ID)
      return index < 0 ? [savedEmployee, ...current] : current.map((person, row) => row === index ? savedEmployee : person)
    })
    try {
      const response = await fetch('/api/employees', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(savedEmployee) })
      if (!response.ok) throw new Error(`Save failed (${response.status}).`)
      setNotice('Employee saved. The live preview reflects your changes.')
    } catch (error) {
      setNotice(`Preview updated, but employee data was not saved to the workspace: ${error instanceof Error ? error.message : 'API unavailable.'}`)
    }
  }

  const deleteEmployee = async (person: Employee) => {
    const employeeIndex = employees.indexOf(person)
    if (employeeIndex < 0) return
    const nextEmployees = person.EMPLOYEE_ID
      ? employees.filter((item) => item.EMPLOYEE_ID !== person.EMPLOYEE_ID)
      : employees.filter((_, index) => index !== employeeIndex)
    setEmployees(nextEmployees)
    if (person === employee || (person.EMPLOYEE_ID && person.EMPLOYEE_ID === employee.EMPLOYEE_ID)) {
      if (nextEmployees.length) selectEmployee(nextEmployees[0])
      else {
        setEmployee({ ...initialEmployee, PHOTO: '' })
        setSourcePhoto('')
      }
    }
    try {
      const response = await fetch(`/api/employees/${encodeURIComponent(person.EMPLOYEE_ID)}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(`Delete failed (${response.status}).`)
      setNotice(`${person.FULL_NAME || person.EMPLOYEE_ID || 'Employee'} removed.`)
    } catch (error) {
      setNotice(`Employee removed from this session, but not from stored records: ${error instanceof Error ? error.message : 'API unavailable.'}`)
    }
  }

  const deleteStoredTemplate = async (record: StoredTemplate) => {
    try {
      const response = await fetch(`/api/templates/${encodeURIComponent(record.id)}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(`Delete failed (${response.status}).`)
      setStoredTemplates((current) => current.filter((item) => item.id !== record.id))
      if (currentTemplateId === record.id) {
        setTemplate(null)
        setCurrentTemplateId('')
        setMapping({ PHOTO: '', FULL_NAME: '', POSITION: '', EMPLOYEE_ID: '', PHONE_NUMBER: '' })
        setPageTextValues({})
      }
      setNotice(`Template "${record.name}" deleted.`)
    } catch (error) {
      setNotice(`Could not delete "${record.name}": ${error instanceof Error ? error.message : 'API unavailable.'}`)
    }
  }

  const clearExportHistory = async () => {
    try {
      const response = await fetch('/api/exports', { method: 'DELETE' })
      if (!response.ok) throw new Error(`Clear failed (${response.status}).`)
      setHistory([])
      setExportRecords([])
      setNotice('Export history cleared.')
    } catch (error) {
      setNotice(`Could not clear export history: ${error instanceof Error ? error.message : 'API unavailable.'}`)
    }
  }

  const exportSvg = (person = employee, qrData = qrCodeDataUrl) => {
    const source = template?.kind === 'SVG' && template.source ? applyTemplate(template, person, mapping, textStyleOverrides, customFonts, includeQrCode ? qrData : '', { x: qrX, y: qrY, size: qrSize }, autoFitText, photoZoom, photoAdjustments) : createCardSvg(person, qrData)
    return new Blob([source], { type: 'image/svg+xml;charset=utf-8' })
  }

  const createCardSvg = (person: Employee, qrData = qrCodeDataUrl) => {
    const esc = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char] || char)
    const photoClipPath = photoCropCircle ? '<circle cx="210" cy="359" r="130"/>' : '<rect x="80" y="196" width="260" height="326" rx="12"/>'
    const safePhoto = person.PHOTO && /^data:image\/(png|jpeg);base64,/i.test(person.PHOTO) ? `<defs><clipPath id="card-photo-clip">${photoClipPath}</clipPath>${createPhotoFilterMarkup(photoAdjustments)}</defs><g clip-path="url(#card-photo-clip)"><image href="${person.PHOTO}" x="80" y="196" width="260" height="326" preserveAspectRatio="xMidYMid slice" filter="url(#photo-adjustments)" transform="translate(${340 + photoOffset.x * 2} ${359 + photoOffset.y * 2}) scale(${photoZoom}) translate(-340 -359)"/></g>` : '<circle cx="193" cy="195" r="53" fill="#d5ded8"/><path d="M98 365c6-73 42-108 95-108s89 35 95 108" fill="#d5ded8"/>'
    const textMarkup = (key: Field, value: string, x: number, y: number) => {
      const originalStyle = resolveTextStyle(key, undefined, textStyleOverrides)
      const availableWidth = key === 'PHONE_NUMBER' ? 75 : key === 'EMPLOYEE_ID' ? 180 : 180
      const style = autoFitText ? fitTextStyle(value, originalStyle, availableWidth, originalStyle.fontSize * originalStyle.lineHeight) : originalStyle
      const renderedText = formatTextWithStyle(value, style)
      const anchor = style.align === 'center' ? 'middle' : style.align === 'right' ? 'end' : 'start'
      const fontSize = style.fontSize * 2
      const width = Math.max(1, renderedText.length * fontSize * 0.6 + Math.max(0, renderedText.length - 1) * style.letterSpacing * 2)
      const highlightX = style.align === 'center' ? x - width / 2 : style.align === 'right' ? x - width : x
      const highlight = style.highlightOpacity > 0 ? `<rect x="${highlightX - style.highlightPadding * 2}" y="${y - fontSize * 0.86 - style.highlightPadding * 2}" width="${width + style.highlightPadding * 4}" height="${fontSize + style.highlightPadding * 4}" rx="2" fill="${style.highlightColor}" fill-opacity="${style.highlightOpacity / 100}"/>` : ''
      const decoration = [style.underline ? 'underline' : '', style.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ')
      const shadow = style.shadowOpacity > 0 ? ` filter="drop-shadow(${style.shadowX * 2}px ${style.shadowY * 2}px ${style.shadowBlur * 2}px ${colorWithOpacity(style.shadowColor, style.shadowOpacity)})"` : ''
      const stroke = style.outlineWidth > 0 ? ` stroke="${style.outlineColor}" stroke-width="${style.outlineWidth * 2}" stroke-linejoin="round" paint-order="stroke fill"` : ''
      const attributes = textStyleOverrides[key] || autoFitText
        ? `font-family="${esc(style.fontFamily)}" font-size="${fontSize}" font-weight="${style.fontWeight}" font-style="${style.italic ? 'italic' : 'normal'}" fill="${esc(style.color)}" fill-opacity="${style.opacity / 100}" text-anchor="${anchor}" letter-spacing="${style.letterSpacing * 2}" text-decoration="${decoration || 'none'}"${style.verticalAlign !== 'middle' ? ` dominant-baseline="${style.verticalAlign === 'top' ? 'hanging' : 'text-after-edge'}"` : ''}${stroke}${shadow}`
        : ''
      return `${highlight}<text x="${x}" y="${y}" ${attributes}>${esc(renderedText)}</text>`
    }
    const qrSizePx = 1050 * qrSize / 100
    const qrMarkup = includeQrCode && qrData.startsWith('data:image/png;base64,') ? `<image href="${qrData}" x="${Math.min(1050 - qrSizePx, 1050 * qrX / 100)}" y="${Math.min(600 - qrSizePx, 600 * qrY / 100)}" width="${qrSizePx}" height="${qrSizePx}" preserveAspectRatio="none"/>` : ''
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1050" height="600" viewBox="0 0 1050 600">${svgFontFaceMarkup(customFonts)}<rect width="1050" height="600" rx="20" fill="#f5f4ed"/><rect width="24" height="600" fill="#d75338"/><path d="M24 0h1026v152H24z" fill="#1f3935"/><text x="80" y="85" font-family="Arial,sans-serif" font-size="24" fill="#db765d" font-weight="700" letter-spacing="3">FIELDNOTES / STUDIO</text><text x="80" y="128" font-family="Arial,sans-serif" font-size="18" fill="#dce5db">DESIGNING THINGS THAT MATTER</text><rect x="80" y="196" width="260" height="326" rx="12" fill="#e2e4da"/>${safePhoto}${textMarkup('FULL_NAME', formatEmployeeField('FULL_NAME', person.FULL_NAME), 392, 286)}${textMarkup('POSITION', formatEmployeeField('POSITION', person.POSITION), 394, 338)}<path d="M394 380h540" stroke="#d5d9cf" stroke-width="2"/><text x="394" y="430" font-family="Arial,sans-serif" font-size="16" fill="#8a928c" letter-spacing="2">EMPLOYEE ID</text>${textMarkup('EMPLOYEE_ID', person.EMPLOYEE_ID, 394, 464)}<text x="710" y="430" font-family="Arial,sans-serif" font-size="16" fill="#8a928c" letter-spacing="2">PHONE</text>${textMarkup('PHONE_NUMBER', person.PHONE_NUMBER, 710, 464)}${qrMarkup}<circle cx="945" cy="545" r="7" fill="#d75338"/></svg>`
  }

  const printCardSides = async () => {
    if (printingSheet || printingCardSides) {
      setNotice('A print job is already being prepared.')
      return
    }
    if ((template?.kind === 'AI' || template?.kind === 'PDF') && !template.preview) {
      setNotice('This source has no PDF-compatible preview to print.')
      return
    }
    const pageCount = template?.pages?.length ? Math.min(template.pages.length, 2) : 1
    const urls: string[] = []
    try {
      for (let page = 1; page <= pageCount; page++) {
        let blob: Blob
        if (template?.kind === 'AI' || template?.kind === 'PDF') {
          const background = template.pages?.[page - 1] || template.preview
          if (!background) throw new Error(`Preview for page ${page} is unavailable.`)
          const overlays = createLiveTextOverlays(template, employee, mapping, textStyleOverrides, pageTextValues, page, autoFitText)
          const markup = createLiveOverlayMarkup(template, employee, overlays, photoZoom, photoOffset, photoAdjustments, page, customFonts, includeQrCode ? qrCodeDataUrl : '', { x: qrX, y: qrY, size: qrSize })
          blob = new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${template.width}" height="${template.height}" viewBox="0 0 ${template.width} ${template.height}"><image href="${background}" width="${template.width}" height="${template.height}"/>${markup}</svg>`], { type: 'image/svg+xml;charset=utf-8' })
        } else {
          blob = exportSvg(employee, qrCodeDataUrl)
        }
        urls.push(URL.createObjectURL(blob))
      }
      cardPrintUrlsRef.current = urls
      setCardPrintUrls(urls)
      setPrintingCardSides(true)
      setNotice(`Preparing ${urls.length} card side${urls.length === 1 ? '' : 's'} for printing…`)
    } catch (error) {
      urls.forEach((url) => URL.revokeObjectURL(url))
      setNotice(error instanceof Error ? error.message : 'Could not prepare the card sides for printing.')
    }
  }
  printCardActionRef.current = () => { void printCardSides() }

  const printAllCards = async () => {
    if (!employees.length) { setNotice('There are no employee cards to print.'); return }
    if ((template?.kind === 'AI' || template?.kind === 'PDF') && !(template.pages?.[previewPage - 1] || template.preview)) {
      setNotice('This source has no printable preview. Open an SVG template or use the built-in card before printing a sheet.')
      return
    }
    const urls: string[] = []
    try {
      for (const person of employees) {
        const qrData = includeQrCode ? await makeEmployeeQr(person) : ''
        let blob: Blob
        if ((template?.kind === 'AI' || template?.kind === 'PDF') && template) {
          const background = template.pages?.[previewPage - 1] || template.preview!
          const overlays = createLiveTextOverlays(template, person, mapping, textStyleOverrides, pageTextValues, previewPage, autoFitText)
          const markup = createLiveOverlayMarkup(template, person, overlays, photoZoom, photoOffset, photoAdjustments, previewPage, customFonts, includeQrCode ? qrData : '', { x: qrX, y: qrY, size: qrSize })
          const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${template.width}" height="${template.height}" viewBox="0 0 ${template.width} ${template.height}"><image href="${background}" width="${template.width}" height="${template.height}"/>${markup}</svg>`
          blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
        } else {
          blob = exportSvg(person, qrData)
        }
        urls.push(URL.createObjectURL(blob))
      }
      printUrlsRef.current = urls
      setPrintSheetUrls(urls)
      setPrintingSheet(true)
      setNotice(`Preparing ${urls.length} employee cards on A4 sheets…`)
    } catch (error) {
      urls.forEach((url) => URL.revokeObjectURL(url))
      setNotice(error instanceof Error ? error.message : 'Could not prepare the print sheets.')
    }
  }

  const exportFile = async (format: string) => {
    setExporting(true)
    try {
      const base = (employee.FULL_NAME || 'employee').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase()
      if (format === 'SVG' && (template?.kind === 'AI' || template?.kind === 'PDF')) {
        setNotice('SVG export is not available for AI/PDF sources because it would flatten or replace the original artwork. Use the Illustrator bridge for editable AI output.')
        return
      }
      if ((format === 'PNG' || format === 'PDF') && template?.kind === 'AI' && !template.preview) {
        setNotice('This AI file has no PDF-compatible preview to export. Use the Illustrator bridge to create an editable AI file.')
        return
      }
      if (format === 'SVG') downloadBlob(exportSvg(), `${base}.svg`)
      if (format === 'PNG' || format === 'PDF') {
        const pdfModule = format === 'PDF' ? await import('jspdf') : null
        const highResolutionPage = template?.pdfDocument ? await renderPdfPage(template.pdfDocument, previewPage, (300 / 72) * exportScale, liveTextOverlays) : null
        const sourcePreview = highResolutionPage?.preview || (template?.preview ? template.pages?.[previewPage - 1] || template.preview : '')
        const sourceWidthPt = highResolutionPage?.widthPt || template?.width || 1050
        const sourceHeightPt = highResolutionPage?.heightPt || template?.height || 600
        const svg = sourcePreview ? '' : await exportSvg().text()
        const image = new Image()
        const imageUrl = sourcePreview || URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
        image.src = imageUrl
        await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('Preview could not be rendered.')) })
        const naturalWidth = image.naturalWidth || 1050
        const naturalHeight = image.naturalHeight || 600
        const requestedScale = highResolutionPage ? 1 : exportScale
        const previewScale = Math.min(requestedScale, Math.sqrt(maxExportPixels / (naturalWidth * naturalHeight)), 32767 / naturalWidth, 32767 / naturalHeight)
        const outputWasCapped = Boolean(highResolutionPage?.wasCapped) || previewScale < requestedScale
        const canvas = document.createElement('canvas'); canvas.width = Math.ceil(naturalWidth * previewScale); canvas.height = Math.ceil(naturalHeight * previewScale)
        const context = canvas.getContext('2d')!
        if (format === 'PDF') { context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height) }
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        if (!sourcePreview) URL.revokeObjectURL(imageUrl)
        if (sourcePreview && isPdfBackedTemplate(template) && (employee.PHOTO || (!highResolutionPage && liveTextOverlays.length > 0) || includeQrCode)) {
          const overlayMarkup = createLiveOverlayMarkup(template, employee, highResolutionPage ? [] : liveTextOverlays, photoZoom, photoOffset, photoAdjustments, previewPage, customFonts, includeQrCode ? qrCodeDataUrl : '', { x: qrX, y: qrY, size: qrSize })
          const overlaySvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${template.width}" height="${template.height}" viewBox="0 0 ${template.width} ${template.height}">${overlayMarkup}</svg>`
          const overlayImage = new Image()
          const overlayUrl = URL.createObjectURL(new Blob([overlaySvg], { type: 'image/svg+xml' }))
          overlayImage.src = overlayUrl
          await new Promise<void>((resolve, reject) => { overlayImage.onload = () => resolve(); overlayImage.onerror = () => reject(new Error('Could not render edited text for export.')) })
          context.drawImage(overlayImage, 0, 0, canvas.width, canvas.height)
          URL.revokeObjectURL(overlayUrl)
        }
        if (format === 'PNG') {
          const pngBlob = await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not encode the PNG export.')), 'image/png')
          })
          downloadBlob(pngBlob, `${base}.png`)
        }
        else {
          const widthPt = sourcePreview ? sourceWidthPt : canvas.width * 72 / (300 * exportScale)
          const heightPt = sourcePreview ? sourceHeightPt : canvas.height * 72 / (300 * exportScale)
          const pdf = new pdfModule!.jsPDF({ orientation: widthPt >= heightPt ? 'landscape' : 'portrait', unit: 'pt', format: [widthPt, heightPt] })
          pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, widthPt, heightPt)
          downloadBlob(pdf.output('blob'), `${base}${sourcePreview && template?.pages?.length ? `-page-${previewPage}` : ''}.pdf`)
        }
        if (highResolutionPage) {
          const dpi = Math.round(canvas.width / sourceWidthPt * 72)
          setNotice(`${format} exported at ${canvas.width} × ${canvas.height} px (${dpi} DPI), page ${previewPage}.${outputWasCapped ? ' Resolution was limited to a browser-safe size.' : ''}`)
        } else if (outputWasCapped) setNotice(`${format} exported at ${canvas.width} × ${canvas.height} px; resolution was limited to a browser-safe size.`)
        else if (sourcePreview) setNotice(`${format} exported from the original artwork preview, page ${previewPage}.`)
      }
      if (format === 'ZIP') {
        const JSZip = (await import('jszip')).default
        const zip = new JSZip()
        if (template?.kind === 'AI') {
          for (const person of employees) {
            const sourceTexts = Object.fromEntries(fields.map(({ key }) => [key, template.objects.find((object) => object.id === mapping[key])?.value || ''])) as Partial<Record<Field, string>>
            zip.file(`${person.EMPLOYEE_ID || person.FULL_NAME}-illustrator.jsx`, illustratorBridge(person, sourceTexts, customTextEdits, illustratorTextStyles))
          }
          downloadBlob(await zip.generateAsync({ type: 'blob' }), 'employee-illustrator-bridges.zip')
        } else {
          for (const person of employees) {
            const qrData = includeQrCode ? await makeEmployeeQr(person) : ''
            zip.file(`${person.EMPLOYEE_ID || person.FULL_NAME}.svg`, exportSvg(person, qrData))
          }
          downloadBlob(await zip.generateAsync({ type: 'blob' }), 'employee-cards.zip')
        }
      }
      if (format === 'AI') {
        const sourceTexts = Object.fromEntries(fields.map(({ key }) => [key, template?.objects.find((object) => object.id === mapping[key])?.value || ''])) as Partial<Record<Field, string>>
        const jsx = illustratorBridge(employee, sourceTexts, customTextEdits, illustratorTextStyles)
        downloadBlob(new Blob([jsx], { type: 'text/javascript;charset=utf-8' }), `${base}-illustrator-bridge.jsx`)
        setNotice('Illustrator script (.jsx) downloaded. In Illustrator, choose File > Scripts > Other Script, open it, then select your original .AI file. The edited .AI is saved beside the original.')
      } else if (format !== 'PNG' && format !== 'PDF') setNotice(format === 'ZIP' && template?.kind === 'AI' ? 'Illustrator bridge scripts exported. Run each JSX file in Illustrator and select the original AI template.' : `${format} export ready.`)
      setHistory((items) => [`${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${employee.FULL_NAME} · ${format}`, ...items].slice(0, 8))
      try {
        const response = await fetch('/api/exports', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ employee: employee.FULL_NAME, format }) })
        if (!response.ok) throw new Error(`History save failed (${response.status}).`)
        const record = await response.json() as ExportRecord
        setExportRecords((items) => [record, ...items].slice(0, 100))
      } catch (error) {
        setNotice(`Export completed, but history was not saved: ${error instanceof Error ? error.message : 'API unavailable.'}`)
      }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Export failed.') }
    finally { setExporting(false) }
  }

  const illustratorBridge = (person: Employee, sourceTexts: Partial<Record<Field, string>>, customEdits: TemplateTextEdit[] = [], textStyles: Partial<Record<Field, TextStyle>> = {}) => {
    const values = JSON.stringify({ FULL_NAME: formatVietnameseUppercase(person.FULL_NAME), POSITION: formatVietnameseUppercase(person.POSITION), EMPLOYEE_ID: person.EMPLOYEE_ID, PHONE_NUMBER: person.PHONE_NUMBER })
    const matches = JSON.stringify(sourceTexts)
    const extraTextEdits = JSON.stringify(customEdits)
    const styles = JSON.stringify(textStyles)
    return `#target illustrator
var values = ${values};
var suggestedMatches = ${matches};
var extraTextEdits = ${extraTextEdits};
var textStyles = ${styles};
var source = null;
var doc = null;
if (app.documents.length > 0 && confirm("Use the currently active Illustrator document (" + app.activeDocument.name + ")?")) {
  doc = app.activeDocument;
  try { source = doc.fullName; } catch (error) { doc = null; alert("Save the active Illustrator document before running this script."); }
} else {
  source = File.openDialog("Select the original Illustrator template", "Adobe Illustrator:*.ai");
  if (source && source.exists) {
    try { doc = app.open(source); } catch (error) { alert("Could not open selected Illustrator file: " + source.fsName + ". " + error); }
  } else if (source) alert("Selected Illustrator file was not found: " + source.fsName);
}
if (doc && source) {
  var keys = ["FULL_NAME", "POSITION", "EMPLOYEE_ID", "PHONE_NUMBER"];
  var matchText = {};
  for (var k = 0; k < keys.length; k++) {
    var key = keys[k];
    var suggested = suggestedMatches[key] || "{{" + key + "}}";
    matchText[key] = prompt("Confirm the existing template text for " + key + ":", suggested);
  }
  function normalizeText(value) { return String(value || "").replace(/[\\r\\n\\t]+/g, " ").replace(/\\s+/g, " ").replace(/^\\s+|\\s+$/g, "").toLowerCase(); }
  function applyTextTransform(value, style) {
    value = String(value || "");
    if (!style) return value;
    if (style.textTransform === "uppercase") return value.toUpperCase();
    if (style.textTransform === "lowercase") return value.toLowerCase();
    if (style.textTransform === "capitalize") return value.replace(/\\b\\w/g, function (character) { return character.toUpperCase(); });
    return value;
  }
  function applyTextStyle(frame, style) {
    if (!style) return;
    var attributes = frame.textRange.characterAttributes;
    attributes.size = style.fontSize;
    attributes.fauxBold = style.fontWeight >= 600;
    attributes.fauxItalic = style.italic;
    if (typeof attributes.opacity !== "undefined") attributes.opacity = style.opacity;
    if (typeof attributes.tracking !== "undefined") attributes.tracking = style.letterSpacing;
    if (typeof attributes.underline !== "undefined") attributes.underline = style.underline;
    if (typeof attributes.strikeThrough !== "undefined") attributes.strikeThrough = style.strikethrough;
    if (typeof attributes.leading !== "undefined") attributes.leading = style.fontSize * style.lineHeight;
    var family = String(style.fontFamily).split(",")[0].replace(/^\\s+|\\s+$/g, "").replace(/^['"]|['"]$/g, "");
    var selectedFont = null;
    for (var f = 0; f < app.textFonts.length; f++) {
      if (app.textFonts[f].family === family || app.textFonts[f].name === family) { selectedFont = app.textFonts[f]; break; }
    }
    if (selectedFont) attributes.textFont = selectedFont;
    else alert("Font not found in Illustrator: " + family + ". The existing font was kept.");
    var colorMatch = String(style.color).match(/^#([0-9a-f]{6})$/i);
    if (colorMatch) {
      var color = new RGBColor();
      color.red = parseInt(colorMatch[1].substr(0, 2), 16);
      color.green = parseInt(colorMatch[1].substr(2, 2), 16);
      color.blue = parseInt(colorMatch[1].substr(4, 2), 16);
      attributes.fillColor = color;
    }
    var justification = style.align === "center" ? Justification.CENTER : style.align === "right" ? Justification.RIGHT : Justification.LEFT;
    frame.textRange.paragraphAttributes.justification = justification;
  }
  for (var i = 0; i < doc.textFrames.length; i++) {
    var frame = doc.textFrames[i];
    for (var j = 0; j < keys.length; j++) {
      var field = keys[j];
      if (frame.name === field || frame.contents === "{{" + field + "}}" || (matchText[field] && normalizeText(frame.contents) === normalizeText(matchText[field]))) {
        frame.contents = applyTextTransform(values[field], textStyles[field]);
        applyTextStyle(frame, textStyles[field]);
      }
    }
    var normalizedFrameText = normalizeText(frame.contents);
    for (var e = 0; e < extraTextEdits.length; e++) {
      if (normalizeText(extraTextEdits[e].source) === normalizedFrameText) { frame.contents = applyTextTransform(extraTextEdits[e].value, extraTextEdits[e].textStyle); applyTextStyle(frame, extraTextEdits[e].textStyle); break; }
    }
  }
  var photoFile = File.openDialog("Optional: choose a replacement photo for a placed item named PHOTO");
  if (photoFile) for (var p = 0; p < doc.placedItems.length; p++) {
    var placed = doc.placedItems[p];
    if (placed.name === "PHOTO" || placed.name === "{{PHOTO}}") placed.relink(photoFile);
  }
  var outputId = String(values.EMPLOYEE_ID || "employee");
  var safeOutputId = "";
  for (var c = 0; c < outputId.length; c++) {
    var character = outputId.charAt(c);
    safeOutputId += /[a-z0-9._-]/i.test(character) ? character : "_";
  }
  outputId = safeOutputId;
  var outputName = source.name.replace(/\\.ai$/i, "") + "-" + outputId + ".ai";
  var out = new File(source.parent.fsName + "/" + outputName);
  var options = new IllustratorSaveOptions(); options.pdfCompatible = true;
  doc.saveAs(out, options); alert("Saved editable Illustrator file: " + out.fsName);
}
`
  }

  const selectEmployee = (person: Employee) => {
    setEmployee(person)
    setSourcePhoto(person.PHOTO)
    setSourcePhotoZoom(1)
    setSourcePhotoOffset({ x: 0, y: 0 })
    setSourcePhotoScaleX(1)
    setSourcePhotoScaleY(1)
    setPhotoZoom(1)
    setPhotoOffset({ x: 0, y: 0 })
    setPhotoAdjustments(defaultPhotoAdjustments)
  }
  const navItems = [{ label: 'Dashboard', icon: LayoutDashboard }, { label: 'Upload template', icon: CloudUpload }, { label: 'Employee editor', icon: Users }, { label: 'Template management', icon: FolderOpen }, { label: 'Export history', icon: History }, { label: 'Settings', icon: Settings }]
  const cardStyleVariables: CardStyleVariables = {
    '--photo-brightness': `${photoAdjustments.brightness}%`,
    '--photo-contrast': `${photoAdjustments.contrast}%`,
    '--photo-saturation': `${photoAdjustments.saturation}%`,
    '--photo-frame-height': photoCropCircle ? 'auto' : '84%',
    '--photo-frame-aspect': photoCropCircle ? '1' : 'auto',
    '--photo-border-radius': photoCropCircle ? '50%' : '5px',
    '--photo-corner-display': photoCropCircle ? 'none' : 'block',
  }
  fields.forEach(({ key }) => {
    if (!textStyleOverrides[key] && !autoFitText) return
    const originalStyle = resolveTextStyle(key, undefined, textStyleOverrides)
    const availableWidth = key === 'PHONE_NUMBER' || key === 'EMPLOYEE_ID' ? 82 : 180
    const style = autoFitText ? fitTextStyle(formatEmployeeField(key, employee[key]), originalStyle, availableWidth, originalStyle.fontSize * originalStyle.lineHeight) : originalStyle
    const prefix = key === 'FULL_NAME' ? 'full-name' : key === 'POSITION' ? 'position' : key === 'EMPLOYEE_ID' ? 'employee-id' : 'phone-number'
    Object.assign(cardStyleVariables, {
      [`--${prefix}-font-family`]: style.fontFamily,
      [`--${prefix}-font-size`]: `${style.fontSize}px`,
      [`--${prefix}-font-weight`]: String(style.fontWeight),
      [`--${prefix}-opacity`]: String(style.opacity / 100),
      [`--${prefix}-font-style`]: style.italic ? 'italic' : 'normal',
      [`--${prefix}-color`]: style.color,
      [`--${prefix}-align`]: style.align,
      [`--${prefix}-letter-spacing`]: `${style.letterSpacing}px`,
      [`--${prefix}-line-height`]: String(style.lineHeight),
      [`--${prefix}-text-transform`]: style.textTransform,
      [`--${prefix}-text-decoration`]: [style.underline ? 'underline' : '', style.strikethrough ? 'line-through' : ''].filter(Boolean).join(' ') || 'none',
      [`--${prefix}-text-shadow`]: style.shadowOpacity > 0 ? `${style.shadowX}px ${style.shadowY}px ${style.shadowBlur}px ${colorWithOpacity(style.shadowColor, style.shadowOpacity)}` : 'none',
      [`--${prefix}-outline-color`]: style.outlineColor,
      [`--${prefix}-outline-width`]: `${style.outlineWidth}px`,
      [`--${prefix}-highlight-color`]: colorWithOpacity(style.highlightColor, style.highlightOpacity),
      [`--${prefix}-highlight-padding`]: `${style.highlightOpacity > 0 ? style.highlightPadding : 0}px`,
      [`--${prefix}-vertical-offset`]: `${style.verticalAlign === 'top' ? -style.fontSize / 2 : style.verticalAlign === 'bottom' ? style.fontSize / 2 : 0}px`,
    })
  })
  const printUnitScale = template && (template.kind === 'AI' || template.kind === 'PDF') ? 1 : 0.75
  const printDimension = (value: number) => Number.isFinite(value) && value > 0 ? Math.min(value * printUnitScale, 1440) : 72
  const printPageSize = printingSheet ? 'A4 portrait' : template
    ? `${printDimension(template.width)}pt ${printDimension(template.height)}pt`
    : '252pt 144pt'
  const printPageMargin = printingSheet ? '8mm' : '0'
  const renderNavigationPage = () => {
    if (activeNav === 'Dashboard') return (
      <section className="workspace-page">
        <div className="page-heading"><div><div className="eyebrow">PEOPLE OPERATIONS / OVERVIEW</div><h1>Dashboard</h1><p>Your card-production workspace at a glance.</p></div><button className="button-primary" onClick={() => setActiveNav('Employee editor')}><Users size={15} /> Open employee editor</button></div>
        <div className="dashboard-stats">
          <article><span>EMPLOYEES</span><strong>{employees.length}</strong><small>People in the current roster</small></article>
          <article><span>SAVED TEMPLATES</span><strong>{storedTemplates.length}</strong><small>Files in workspace storage</small></article>
          <article><span>RECENT EXPORTS</span><strong>{exportRecords.length}</strong><small>Saved export records</small></article>
        </div>
        <section className="workspace-card"><h2>Quick actions</h2><div className="quick-actions">
          <button onClick={() => { setActiveNav('Upload template'); fileInput.current?.click() }}><CloudUpload size={18} /><strong>Upload template</strong><span>Use an SVG, PDF, or Illustrator file</span></button>
          <button onClick={() => { setActiveNav('Employee editor'); csvInput.current?.click() }}><Upload size={18} /><strong>Import roster</strong><span>Bring in employee details from CSV/XLSX</span></button>
          <button onClick={() => setActiveNav('Export history')}><History size={18} /><strong>Review exports</strong><span>See previously generated files</span></button>
        </div></section>
      </section>
    )
    if (activeNav === 'Upload template') return (
      <section className="workspace-page">
        <div className="page-heading"><div><div className="eyebrow">WORKSPACE / TEMPLATES</div><h1>Upload a template</h1><p>Choose an SVG for in-browser editing, or a PDF-compatible PDF/AI source.</p></div></div>
        <div className="workspace-card upload-page-card"><CloudUpload size={34} /><h2>{template ? `Current template: ${template.name}` : 'No template selected'}</h2><p>SVG, PDF, and AI files up to 100 MB are supported.</p><button className="button-primary" onClick={() => fileInput.current?.click()}><Upload size={15} /> Browse files</button></div>
      </section>
    )
    if (activeNav === 'Template management') return (
      <section className="workspace-page">
        <div className="page-heading"><div><div className="eyebrow">WORKSPACE / LIBRARY</div><h1>Template management</h1><p>Manage source files saved in this workspace.</p></div><button className="button-primary" onClick={() => { setActiveNav('Upload template'); fileInput.current?.click() }}><Plus size={15} /> Add template</button></div>
        <div className="workspace-card">
          {storedTemplates.length ? <div className="managed-list">{storedTemplates.map((record) => <div className="managed-row" key={record.id}><FileText size={18} /><div><strong>{record.name}</strong><span>{(record.size / (1024 * 1024)).toFixed(2)} MB · Added {new Date(record.createdAt).toLocaleDateString()}</span></div><button className="button-plain" onClick={() => void deleteStoredTemplate(record)}><Trash2 size={14} /> Delete</button></div>)}</div> : <div className="workspace-empty"><FolderOpen size={24} /><strong>No saved templates</strong><span>Upload a template to add it to this library.</span></div>}
        </div>
      </section>
    )
    if (activeNav === 'Export history') return (
      <section className="workspace-page">
        <div className="page-heading"><div><div className="eyebrow">WORKSPACE / ACTIVITY</div><h1>Export history</h1><p>Download history records saved in this workspace.</p></div><button className="button-secondary" disabled={!exportRecords.length} onClick={() => void clearExportHistory()}><Trash2 size={14} /> Clear history</button></div>
        <div className="workspace-card">
          {exportRecords.length ? <div className="managed-list">{exportRecords.map((record) => <div className="managed-row" key={record.id}><FileArchive size={18} /><div><strong>{record.employee || 'Unnamed employee'} · {record.format}</strong><span>{new Date(record.createdAt).toLocaleString()}</span></div></div>)}</div> : <div className="workspace-empty"><History size={24} /><strong>No saved exports yet</strong><span>Export a card to create the first history record.</span></div>}
        </div>
      </section>
    )
    return (
      <section className="workspace-page">
        <div className="page-heading"><div><div className="eyebrow">WORKSPACE / PREFERENCES</div><h1>Settings</h1><p>Adjust editor preferences for this session.</p></div></div>
        <div className="workspace-card settings-list">
          <label><span><strong>Dark appearance</strong><small>Use the dark workspace theme.</small></span><input type="checkbox" checked={dark} onChange={(event) => setDark(event.target.checked)} /></label>
          <label><span><strong>Auto-fit text</strong><small>Reduce oversized text to fit the detected field bounds.</small></span><input type="checkbox" checked={autoFitText} onChange={(event) => setAutoFitText(event.target.checked)} /></label>
          <label><span><strong>Show grid guides</strong><small>Display alignment guides on the editor canvas.</small></span><input type="checkbox" checked={showGridGuides} onChange={(event) => setShowGridGuides(event.target.checked)} /></label>
          <label><span><strong>Show safe area</strong><small>Show the printable safe-area boundary.</small></span><input type="checkbox" checked={showSafeArea} onChange={(event) => setShowSafeArea(event.target.checked)} /></label>
          <div className="settings-note"><ShieldCheck size={16} /><span>Templates, employee records, and export history are stored by the local workspace API. Appearance and typography presets are kept in this browser.</span></div>
        </div>
      </section>
    )
  }

  return (
    <div className={`${dark ? 'app-shell dark' : 'app-shell'}${printingSheet ? ' printing-sheet' : ''}${printingCardSides ? ' printing-card-sides' : ''}${sidebarCollapsed ? ' sidebar-collapsed' : ''}`} onDragOver={(event) => event.preventDefault()}>
      <style media="print">{`@page{size:${printPageSize};margin:${printPageMargin}}`}</style>
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark">fn</div><div><strong>fieldnotes</strong><span>PEOPLE STUDIO</span></div><button className="collapse-button" title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!sidebarCollapsed} onClick={() => setSidebarCollapsed((value) => !value)}>{sidebarCollapsed ? <ChevronRight size={17} /> : <ChevronLeft size={17} />}</button></div>
        <div className="workspace-switch"><div className="workspace-avatar">F</div><div><strong>Fieldnotes Studio</strong><span>Free workspace</span></div><ChevronDown size={15} /></div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="main-nav">{navItems.map(({ label, icon: Icon }) => <button key={label} className={activeNav.toLowerCase() === label.toLowerCase() ? 'nav-item active' : 'nav-item'} onClick={() => { setActiveNav(label); if (label === 'Upload template') fileInput.current?.click() }}><Icon size={17} strokeWidth={1.8} /><span>{label}</span>{label === 'Export history' && exportRecords.length > 0 && <span className="nav-count">{exportRecords.length}</span>}</button>)}</nav>
        <div className="sidebar-bottom"><div className="storage-label"><span>Storage</span><span>LOCAL</span></div><div className="storage-track"><span /></div><div className="storage-caption">Saved in the workspace data volume</div><div className="sidebar-user"><div className="user-avatar">MA</div><div><strong>Minh Anh Nguyen</strong><span>Workspace admin</span></div><MoreHorizontal size={18} /></div></div>
      </aside>

      <main className="main-area">
        <header className="topbar"><div className="breadcrumbs"><span>Workspace</span><ChevronRight size={14} /><strong>{activeNav}</strong></div><div className="top-actions"><div className="status-chip"><span className="status-dot" /> All changes saved</div><button className="icon-button" title="Help" aria-label="Help" onClick={() => setOpenPanel('help')}><CircleHelp size={18} /></button><button className="icon-button" title="Notifications" aria-label="Notifications" onClick={() => setOpenPanel('notifications')}><Bell size={18} /></button><button className="theme-toggle" title="Toggle theme" aria-label="Toggle theme" onClick={() => setDark(!dark)}>{dark ? <Sun size={16} /> : <Moon size={16} />}</button><div className="top-avatar">MA</div></div></header>
        {activeNav === 'Employee editor' ? (
        <>
        <section className="page-heading"><div><div className="eyebrow"><span>PEOPLE OPERATIONS</span><span className="eyebrow-dot">/</span><span>DESIGN WORKSPACE</span></div><h1>Employee editor</h1><p>Personalize your staff cards, then export print-ready files.</p></div><div className="heading-actions"><button className="button-secondary" onClick={() => csvInput.current?.click()}><Upload size={15} /> Import roster</button><button className="button-primary" onClick={() => void exportFile('AI')} disabled={exporting}><ArrowDownToLine size={16} /> Export card <ChevronDown size={14} /></button></div></section>

        <div className="editor-history-toolbar" aria-label="Edit history">
          <span>History</span>
          <button type="button" disabled={!canUndoEdit} onClick={undoEdit} title="Undo (Ctrl+Z)"><Undo2 size={14} /> Undo</button>
          <button type="button" disabled={!canRedoEdit} onClick={redoEdit} title="Redo (Ctrl+Y)"><Redo2 size={14} /> Redo</button>
        </div>
        <div className="editor-layout">
          <section className="form-column">
            <div className="section-title-row"><div><h2>Employee details</h2><p>Fields update your card preview instantly.</p></div><button className="more-button" title="More options" aria-label="Employee options" onClick={() => setOpenPanel('employee-options')}><MoreHorizontal size={19} /></button></div>
            <div className="employee-tabs"><div className="tabs-scroll">{employees.map((person, index) => <button key={`${person.EMPLOYEE_ID}-${index}`} className={person.EMPLOYEE_ID === employee.EMPLOYEE_ID ? 'employee-tab selected' : 'employee-tab'} onClick={() => selectEmployee(person)}><span className="tab-initials">{person.FULL_NAME.split(' ').map((word) => word[0]).slice(-2).join('')}</span>{person.FULL_NAME.split(' ').slice(-2).join(' ')}</button>)}</div><button className="add-tab" title="Add new employee" onClick={() => { const fresh = { PHOTO: '', FULL_NAME: '', POSITION: '', EMPLOYEE_ID: `EMP-${String(251 + employees.length).padStart(4, '0')}`, PHONE_NUMBER: '' }; setEmployees((current) => [...current, fresh]); selectEmployee(fresh) }}><Plus size={16} /></button></div>
            <div className="form-card">
              <div className="form-card-heading"><div><h3>Personal information</h3><span>EMPLOYEE RECORD</span></div><span className="record-state"><span /> Active</span></div>
              <div className="brand-preset-controls">
                <strong>Brand typography preset</strong>
                <div className="brand-preset-row">
                  <select aria-label="Saved typography presets" value={selectedBrandPreset} onChange={(event) => {
                    const preset = brandPresets.find((item) => item.id === event.target.value)
                    setSelectedBrandPreset(event.target.value)
                    setBrandPresetName(preset?.name || '')
                  }}>
                    <option value="">Choose a saved preset</option>
                    {brandPresets.map((preset) => <option value={preset.id} key={preset.id}>{preset.name}</option>)}
                  </select>
                  <input aria-label="Typography preset name" value={brandPresetName} onChange={(event) => setBrandPresetName(event.target.value)} placeholder="Preset name" maxLength={48} />
                </div>
                <div className="brand-preset-actions">
                  <button type="button" className="button-secondary compact" onClick={saveBrandPreset}>Save preset</button>
                  <button type="button" className="button-secondary compact" onClick={applyBrandPreset} disabled={!selectedBrandPreset}>Apply</button>
                  <button type="button" className="button-plain" onClick={deleteBrandPreset} disabled={!selectedBrandPreset}>Delete</button>
                </div>
              </div>
              <div className="auto-fit-control">
                <label className="typography-toggle"><input type="checkbox" checked={autoFitText} onChange={(event) => setAutoFitText(event.target.checked)} /> Auto-fit text to its field</label>
                <span>Reduce oversized text to fit its template box when possible.</span>
                {textOverflowWarnings.length > 0 && <p role="status">Text may overflow: {textOverflowWarnings.slice(0, 4).join(', ')}{textOverflowWarnings.length > 4 ? ` and ${textOverflowWarnings.length - 4} more` : ''}.</p>}
              </div>
              <div className="field-label photo-label">Photo <span>JPG or PNG · max 10 MB</span></div>
              <div className="photo-uploader" onClick={() => photoInput.current?.click()} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const f = event.dataTransfer.files[0]; if (f) { const dt = new DataTransfer(); dt.items.add(f); if (photoInput.current) { photoInput.current.files = dt.files; photoInput.current.dispatchEvent(new Event('change', { bubbles: true })) } } }}>
                <div className="photo-thumb">{photo ? <img src={photo} alt="Employee" /> : <UserRound size={23} />}</div><div className="photo-copy"><strong>{photo ? 'Photo uploaded' : 'Upload employee photo'}</strong><span>Drag a file here or <b>browse</b></span></div><button className="upload-icon" title="Browse photo"><ImagePlus size={17} /></button>
              </div>
              <button type="button" className="bulk-photo-match" onClick={() => bulkPhotoInput.current?.click()}><ImagePlus size={14} /> Match photos to employee IDs/names</button>
              {sourcePhoto && <div className="source-photo-editor">
                <div className="source-photo-editor-heading"><strong>Edit uploaded photo</strong><span>Full photo is shown; drag or resize it manually</span></div>
                <div className="source-photo-editor-frame" ref={sourcePhotoEditor} onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); const start = { x: event.clientX - sourcePhotoOffset.x, y: event.clientY - sourcePhotoOffset.y }; const move = (pointer: PointerEvent) => setSourcePhotoOffset({ x: pointer.clientX - start.x, y: pointer.clientY - start.y }); const end = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end) }; window.addEventListener('pointermove', move); window.addEventListener('pointerup', end) }} title="Drag to reposition the face">
                  <img src={sourcePhoto} alt="Original uploaded photo crop" draggable={false} style={{ transform: `translate(${sourcePhotoOffset.x}px, ${sourcePhotoOffset.y}px) scale(${sourcePhotoScaleX}, ${sourcePhotoScaleY}) scale(${sourcePhotoZoom})`, filter: `brightness(${photoAdjustments.brightness}%) contrast(${photoAdjustments.contrast}%) saturate(${photoAdjustments.saturation}%)` }} />
                </div>
                <label className="source-photo-zoom">Zoom <span>{Math.round(sourcePhotoZoom * 100)}%</span><input aria-label="Uploaded photo zoom" type="range" min="50" max="300" value={sourcePhotoZoom * 100} onChange={(event) => setSourcePhotoZoom(Number(event.target.value) / 100)} /></label>
                <label className="source-photo-scale">Width <span>{Math.round(sourcePhotoScaleX * 100)}%</span><input aria-label="Uploaded photo width" type="range" min="50" max="200" value={sourcePhotoScaleX * 100} onChange={(event) => setSourcePhotoScaleX(Number(event.target.value) / 100)} /></label>
                <label className="source-photo-scale">Height <span>{Math.round(sourcePhotoScaleY * 100)}%</span><input aria-label="Uploaded photo height" type="range" min="50" max="200" value={sourcePhotoScaleY * 100} onChange={(event) => setSourcePhotoScaleY(Number(event.target.value) / 100)} /></label>
                <div className="source-photo-actions"><button type="button" className="button-save" onClick={() => void applySourcePhotoCrop()}><Check size={14} /> Apply circular crop</button>{employee.PHOTO !== sourcePhoto && <button type="button" className="button-secondary" onClick={() => { updateEmployee('PHOTO', sourcePhoto); setPhotoZoom(1); setPhotoOffset({ x: 0, y: 0 }); setPhotoAdjustments(defaultPhotoAdjustments); setPhotoCropCircle(false); setNotice('Restored the original uploaded photo.') }}>Restore original</button>}</div>
                <p>Adjust width and height independently; changing only one may stretch the photo. The applied crop replaces the card photo, while the original upload stays here.</p>
              </div>}
              <div className="input-fields">{fields.map(({ key, label, icon: Icon }) => {
                const style = resolveTextStyle(key, template?.objects.find((object) => object.id === mapping[key]), textStyleOverrides)
                return <div className="employee-field" key={key}>
                  <label className="field-label">{label}<span className="input-wrap"><Icon size={16} /><input className={key === 'FULL_NAME' || key === 'POSITION' ? 'uppercase-input' : undefined} value={employee[key]} onChange={(event) => updateEmployee(key, event.target.value)} onBlur={(event) => { if (key === 'FULL_NAME' || key === 'POSITION') updateEmployee(key, formatVietnameseUppercase(event.currentTarget.value)) }} placeholder={`Enter ${label.toLowerCase()}`} /></span></label>
                  <TypographyEditor fieldLabel={label} style={style} customFonts={customFonts} onFontUpload={importCustomFont} onChange={(changes) => setTextStyleOverrides((current) => ({ ...current, [key]: { ...current[key], ...changes } }))} onReset={() => setTextStyleOverrides((current) => { const next = { ...current }; delete next[key]; return next })} />
                </div>
              })}</div>
              <div className="crop-controls"><div><strong>Photo framing</strong><span>Drag on the photo to move · zoom 50–300%</span></div><div className="crop-tools"><button title="Zoom out" onClick={() => setPhotoZoom((value) => Math.max(.5, value - .1))}><ZoomOut size={15} /></button><input aria-label="Photo zoom" type="range" min="50" max="300" value={photoZoom * 100} onChange={(event) => setPhotoZoom(Number(event.target.value) / 100)} /><span className="photo-zoom-value">{Math.round(photoZoom * 100)}%</span><button title="Zoom in" onClick={() => setPhotoZoom((value) => Math.min(3, value + .1))}><ZoomIn size={15} /></button></div></div>
              {!template && <div className="photo-shape-row"><span>Photo frame</span><div><button type="button" className={photoCropCircle ? 'photo-shape-option' : 'photo-shape-option selected'} aria-pressed={!photoCropCircle} onClick={() => setPhotoCropCircle(false)}>Rectangle</button><button type="button" className={photoCropCircle ? 'photo-shape-option selected' : 'photo-shape-option'} aria-pressed={photoCropCircle} onClick={() => setPhotoCropCircle(true)}>Circle</button></div></div>}
              <div className="photo-enhancement">
                <div className="photo-enhancement-heading"><div><strong>Photo enhancement</strong><span>Adjustments apply to preview and exports</span></div><button type="button" className="auto-enhance-button" onClick={() => setPhotoAdjustments({ brightness: 108, contrast: 110, saturation: 112 })}><Sparkles size={13} /> Auto improve</button></div>
                <div className="photo-adjustment-grid">
                  {([{ key: 'brightness', label: 'Brightness' }, { key: 'contrast', label: 'Contrast' }, { key: 'saturation', label: 'Color' }] as const).map(({ key, label }) => <label key={key}>{label}<span>{photoAdjustments[key]}%</span><input aria-label={`Photo ${label.toLowerCase()}`} type="range" min="60" max="150" value={photoAdjustments[key]} onChange={(event) => setPhotoAdjustments((current) => ({ ...current, [key]: Number(event.target.value) }))} /></label>)}
                </div>
                <button type="button" className="photo-reset-button" onClick={() => { setPhotoZoom(1); setPhotoOffset({ x: 0, y: 0 }); setPhotoAdjustments(defaultPhotoAdjustments) }}><RotateCcw size={12} /> Reset photo edits</button>
                <p className="photo-quality-note">Local enhancement and high-resolution export improve appearance and output size, but cannot restore details missing from a blurry original like an AI super-resolution model.</p>
              </div>
              <div className="qr-code-controls">
                <label className="typography-toggle"><input type="checkbox" checked={includeQrCode} onChange={(event) => setIncludeQrCode(event.target.checked)} /> Add employee QR contact code</label>
                <p>Scans as a contact card with name, position, employee ID, and phone.</p>
                {includeQrCode && <div className="qr-placement-controls">
                  <label>Horizontal <span>{qrX}%</span><input aria-label="QR horizontal position" type="range" min="0" max="90" value={qrX} onChange={(event) => setQrX(Number(event.target.value))} /></label>
                  <label>Vertical <span>{qrY}%</span><input aria-label="QR vertical position" type="range" min="0" max="80" value={qrY} onChange={(event) => setQrY(Number(event.target.value))} /></label>
                  <label>Size <span>{qrSize}%</span><input aria-label="QR code size" type="range" min="6" max="20" value={qrSize} onChange={(event) => setQrSize(Number(event.target.value))} /></label>
                </div>}
              </div>
              <div className="form-footer"><button className="button-plain" onClick={() => { setEmployee(initialEmployee); setSourcePhoto(initialEmployee.PHOTO); setSourcePhotoZoom(1); setSourcePhotoOffset({ x: 0, y: 0 }); setSourcePhotoScaleX(1); setSourcePhotoScaleY(1); setPhotoZoom(1); setPhotoOffset({ x: 0, y: 0 }); setPhotoAdjustments(defaultPhotoAdjustments); setPhotoCropCircle(false) }}><RotateCcw size={15} /> Reset</button><button className="button-secondary" onClick={() => { setEmployees((current) => [...current, { ...employee, EMPLOYEE_ID: `${employee.EMPLOYEE_ID}-COPY` }]); setNotice('Employee duplicated.') }}><Copy size={15} /> Duplicate</button><button className="button-save" onClick={() => void saveChanges()}><Save size={15} /> Save changes</button></div>
            </div>
            {pageTextFields.length > 0 && <div className="mapping-card"><div className="mapping-heading"><FileText size={16} /><div><strong>Page {previewPage} text fields</strong><span>Edit each text field and its typography; changes appear in the preview and exports.</span></div></div><div className="input-fields">{pageTextFields.map((object, index) => {
              const label = `Page ${previewPage} text ${index + 1}`
              const style = resolveTextStyle('FULL_NAME', object, textStyleOverrides, object.id)
              return <div className="employee-field" key={object.id}>
                <label className="field-label">{`Text ${index + 1} · ${object.value}`}<span className="input-wrap"><FileText size={16} /><input aria-label={label} value={pageTextValues[object.id] ?? object.value} onChange={(event) => setPageTextValues((current) => ({ ...current, [object.id]: event.target.value }))} /></span></label>
                <TypographyEditor fieldLabel={label} style={style} customFonts={customFonts} onFontUpload={importCustomFont} onChange={(changes) => setTextStyleOverrides((current) => ({ ...current, [object.id]: { ...current[object.id], ...changes } }))} onReset={() => setTextStyleOverrides((current) => { const next = { ...current }; delete next[object.id]; return next })} />
              </div>
            })}</div></div>}
            {(template?.kind === 'SVG' || (isPdfBackedTemplate(template) && template.preview)) && <div className="mapping-card"><div className="mapping-heading"><Link2 size={16} /><div><strong>Template field mapping</strong><span>{isPdfBackedTemplate(template) ? `Map PDF text to employee fields.${template.photoFrame ? ' The detected portrait frame uses the uploaded photo.' : ''}` : 'Connect detected text and image objects to employee fields.'}</span></div></div>{template.kind === 'SVG' && <label className="mapping-row"><span>Photo</span><select value={mapping.PHOTO} onChange={(event) => setMapping((current) => ({ ...current, PHOTO: event.target.value }))}><option value="">Not mapped</option>{template.objects.filter((object) => object.type === 'image').map((object) => <option value={object.id} key={object.id}>{object.label}</option>)}</select></label>}{fields.map(({ key, label }) => <label className="mapping-row" key={key}><span>{label}</span><select value={mapping[key]} onChange={(event) => setMapping((current) => ({ ...current, [key]: event.target.value }))}><option value="">Not mapped</option>{template.objects.filter((object) => object.type === 'text').map((object) => <option value={object.id} key={object.id}>{object.label}</option>)}</select></label>)}</div>}
            <div className="bulk-card"><div className="bulk-icon"><Grid2X2 size={17} /></div><div className="bulk-copy"><strong>Working with a team?</strong><span>Import a spreadsheet to create cards in bulk.</span></div><button className="bulk-button" onClick={() => csvInput.current?.click()}>Import CSV / Excel <ChevronRight size={14} /></button></div>
          </section>

          <section className="preview-column">
            <div className="preview-heading"><div><h2>{isPdfBackedTemplate(template) ? 'Original artwork preview' : 'Live preview'}</h2><div className="template-info"><span className="template-dot" /> {template?.name || 'Fieldnotes staff card'} <span className="template-sep">·</span> {template ? `${template.width} × ${template.height} ${template.kind === 'SVG' ? 'px' : 'pt'}` : 'Landscape · 3.5 × 2 in'}</div></div><button className="more-button" title="Preview options" aria-label="Preview options" onClick={() => setOpenPanel('preview-options')}><MoreHorizontal size={19} /></button></div>
            <div className={`preview-board ${isDragging ? 'dragging' : ''}`} onDragEnter={() => setIsDragging(true)} onDragLeave={() => setIsDragging(false)} onDrop={handleDrop} onDoubleClick={() => fileInput.current?.click()}>
              <div className="board-topline"><span><span className="board-live-dot" /> LIVE CANVAS</span><span>100% · RGB</span></div>
              <div className="artboard-wrap" style={{ transform: `scale(${zoom / 100})`, aspectRatio: template?.preview ? `${template.width}/${template.height}` : undefined, ...cardStyleVariables, ...(template?.preview && template.height > template.width ? { width: 'auto', height: '82%' } : {}) }}>
                {template?.preview ? <img className="imported-svg-preview" src={template.pages?.[previewPage - 1] || template.preview} alt={`${template.name} page ${previewPage}`} /> : template?.kind === 'SVG' && previewSvg ? <img className="imported-svg-preview" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(showOriginal ? template.source : previewSvg)}`} alt={showOriginal ? 'Original template preview' : 'Edited template preview'} /> : template?.kind === 'AI' ? <div className="preview-unavailable"><FileText size={28} /><strong>No PDF-compatible preview</strong><span>This AI file is saved unchanged. Open it in Illustrator to inspect and edit its artwork.</span></div> : <div className="staff-card"><div className="card-brand"><div className="brand-line"><span>FIELDNOTES</span><span className="brand-symbol">✳</span></div><small>PEOPLE MAKE THE PLACE</small></div><div className="card-body"><div className="portrait-frame" onPointerDown={(event) => { if (!photo) return; event.currentTarget.setPointerCapture(event.pointerId); const start = { x: event.clientX - photoOffset.x, y: event.clientY - photoOffset.y }; const move = (e: PointerEvent) => setPhotoOffset({ x: e.clientX - start.x, y: e.clientY - start.y }); const end = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end) }; window.addEventListener('pointermove', move); window.addEventListener('pointerup', end) }} title={photo ? 'Drag photo to reposition' : 'Upload a photo to preview'}>{previewEmployee.PHOTO ? <img style={{ transform: `translate(${photoOffset.x}px, ${photoOffset.y}px) scale(${photoZoom})` }} src={previewEmployee.PHOTO} alt="Employee portrait" /> : <div className="portrait-placeholder"><UserRound size={42} strokeWidth={1.2} /><span>PHOTO</span></div>}<div className="portrait-corner" /></div><div className="card-copy"><span className="card-eyebrow">TEAM MEMBER</span><h3>{previewEmployee.FULL_NAME || 'Your Name Here'}</h3><p className="card-position">{previewEmployee.POSITION || 'Your role'}</p><div className="card-divider" /><div className="card-meta"><div><small>EMPLOYEE ID</small><span>{previewEmployee.EMPLOYEE_ID || 'EMP-0000'}</span></div><div><small>PHONE</small><span>{previewEmployee.PHONE_NUMBER || '+84 000 000 000'}</span></div></div></div></div><div className="card-bottom"><span>FIELDNOTES.STUDIO</span><span className="bottom-mark">FN / 24</span></div></div>}
                {isPdfBackedTemplate(template) && template.preview && !showOriginal && <svg className="ai-live-overlay" width={template.width} height={template.height} viewBox={`0 0 ${template.width} ${template.height}`} preserveAspectRatio="none" role="img" aria-label="Edited employee card preview"><title>Edited employee card preview</title><g dangerouslySetInnerHTML={{ __html: createLiveOverlayMarkup(template, employee, liveTextOverlays, photoZoom, photoOffset, photoAdjustments, previewPage) }} />{employee.PHOTO && template.photoFrame?.page === previewPage && <circle cx={template.photoFrame.x + template.photoFrame.width / 2} cy={template.photoFrame.y + template.photoFrame.height / 2} r={Math.min(template.photoFrame.width, template.photoFrame.height) * 0.47} fill="transparent" pointerEvents="all" style={{ cursor: 'grab' }} onPointerDown={(event) => { const bounds = event.currentTarget.ownerSVGElement!.getBoundingClientRect(); const scaleX = template.width / bounds.width; const scaleY = template.height / bounds.height; const startX = event.clientX; const startY = event.clientY; const initial = photoOffset;                 const move = (pointer: PointerEvent) => setPhotoOffset({ x: initial.x + (pointer.clientX - startX) * scaleX, y: initial.y + (pointer.clientY - startY) * scaleY }); const end = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end) }; window.addEventListener('pointermove', move); window.addEventListener('pointerup', end, { once: true }) }} />}</svg>}
                {includeQrCode && qrCodeDataUrl && template?.kind !== 'SVG' && <img className="live-qr-overlay" style={{ left: `${qrX}%`, top: `${qrY}%`, width: `${qrSize}%` }} src={qrCodeDataUrl} alt="Employee contact QR code" />}
                {(showGridGuides || showSafeArea) && <div className={`layout-guides${showGridGuides ? ' show-grid' : ''}`} aria-hidden="true"><div className={showSafeArea ? 'safe-area-guide visible' : 'safe-area-guide'} style={{ inset: `${safeAreaInset}%` }} /></div>}
                {isDragging && <div className="drop-overlay"><CloudUpload size={28} /><strong>Drop your template here</strong><span>SVG, PDF, or Adobe Illustrator</span></div>}
              </div>
              <div className="board-corner bottom-left">{template?.pages ? `PAGE ${previewPage} / ${template.pages.length}` : 'ARTBOARD 01'}</div><div className="board-corner bottom-right">W {template?.width || 1050} · H {template?.height || 600}</div>
            </div>
            <div className="preview-toolbar"><div className="zoom-tools"><button title="Zoom out" onClick={() => setZoom((value) => Math.max(25, value - 10))}><ZoomOut size={16} /></button><input aria-label="Canvas zoom" type="range" min="25" max="250" step="5" value={zoom} onChange={(event) => setZoom(Number(event.target.value))} /><span>{zoom}%</span><button title="Zoom in" onClick={() => setZoom((value) => Math.min(250, value + 10))}><ZoomIn size={16} /></button><i /><button title="Fit to screen" onClick={() => setZoom(100)}><span className="fit-icon">□</span></button></div>{template?.pages && template.pages.length > 1 && <div className="page-switch"><button title="Previous page" disabled={previewPage <= 1} onClick={() => setPreviewPage((page) => Math.max(1, page - 1))}><ChevronLeft size={14} /></button><span>{previewPage} / {template.pages.length}</span><button title="Next page" disabled={previewPage >= template.pages.length} onClick={() => setPreviewPage((page) => Math.min(template.pages!.length, page + 1))}><ChevronRight size={14} /></button></div>}<div className="canvas-actions"><button className={showOriginal ? 'compare-button enabled' : 'compare-button'} disabled={template?.kind === 'AI' && !template.preview} onMouseDown={() => setShowOriginal(true)} onMouseUp={() => setShowOriginal(false)} onMouseLeave={() => setShowOriginal(false)} onKeyDown={(event) => { if (event.key === ' ' || event.key === 'Enter') setShowOriginal(true) }} onKeyUp={() => setShowOriginal(false)} onBlur={() => setShowOriginal(false)}><ArrowLeftRight size={14} /> Hold to compare</button><label className="resolution-picker" title="PNG/PDF export size"><span>Export</span><select aria-label="Export resolution" value={exportScale} onChange={(event) => setExportScale(Number(event.target.value))}><option value={2}>2×</option><option value={4}>4×</option></select></label><button className="export-menu" disabled={exporting} onClick={() => void exportFile('PNG')}><ArrowDownToLine size={15} /> {exporting ? 'Exporting…' : 'Export'} <ChevronDown size={13} /></button></div></div>
            <div className="guide-controls" aria-label="Layout guides">
              <label><input type="checkbox" checked={showGridGuides} onChange={(event) => setShowGridGuides(event.target.checked)} /> Grid</label>
              <label><input type="checkbox" checked={showSafeArea} onChange={(event) => setShowSafeArea(event.target.checked)} /> Safe area</label>
              {showSafeArea && <label className="safe-area-range">Inset <span>{safeAreaInset}%</span><input aria-label="Safe area inset" type="range" min="2" max="15" value={safeAreaInset} onChange={(event) => setSafeAreaInset(Number(event.target.value))} /></label>}
              <span>Guides are preview-only</span>
            </div>
            <div className="template-drop" onClick={() => fileInput.current?.click()}><div className="drop-icon"><FilePlus2 size={17} /></div><div><strong>{template ? template.name : 'Drop your own template'}</strong><span>{template ? template.kind === 'AI' ? 'PDF-compatible preview · edits apply in Illustrator and preview exports' : template.kind === 'PDF' ? 'Edit detected text and portrait overlays · original PDF stays unchanged' : 'Click to replace template · SVG text, images, and photo framing are editable' : 'Edit SVG templates in-browser; add PDF/AI for preview-based edits'}</span></div><button type="button" className="browse-button" onClick={(event) => { event.stopPropagation(); fileInput.current?.click() }}>Browse files <ChevronRight size={14} /></button></div>
            {template?.kind !== 'SVG' && template && <div className="ai-notice"><ShieldCheck size={17} /><span><strong>Original artwork is shown above.</strong> Text edits update the live preview and PNG/PDF exports. To change the native Illustrator text objects, export the JSX bridge, run it in Illustrator, confirm each detected source text, then save the edited .AI copy. Photo relinking requires a placed image named PHOTO in Illustrator.</span></div>}
          </section>
        </div>

        <div className="print-sheet-panel">
          <div><strong>Print roster on A4</strong><span>Place every employee card on printable sheets with cut guides.</span></div>
          <label>Columns<select aria-label="Cards per A4 row" value={printColumns} onChange={(event) => setPrintColumns(Number(event.target.value))}><option value={1}>1</option><option value={2}>2</option><option value={3}>3</option></select></label>
          <button type="button" className="button-secondary" disabled={printingSheet} onClick={() => void printAllCards()}><FileImage size={14} /> Print {employees.length} cards</button>
        </div>

        <section className="bottom-row"><div className="roster-panel"><div className="panel-heading"><div><h2>Roster preview</h2><span>{employees.length} employees · ready to export</span></div><div className="roster-actions"><div className="search-box"><Search size={14} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search people" /></div><button className="button-secondary compact" disabled={!employees.length} onClick={() => void exportRoster()}><ArrowDownToLine size={14} /> Export CSV</button><button className="button-secondary compact" onClick={() => csvInput.current?.click()}><Plus size={14} /> Add people</button></div></div><div className="roster-table-wrap"><table><thead><tr><th>EMPLOYEE</th><th>POSITION</th><th>ID</th><th>PHONE</th><th>STATUS</th><th /></tr></thead><tbody>{employees.map((person, index) => ({ person, index })).filter(({ person }) => `${person.FULL_NAME} ${person.EMPLOYEE_ID}`.toLowerCase().includes(search.toLowerCase())).map(({ person, index }) => <tr key={`${person.EMPLOYEE_ID}-${index}`} onClick={() => { selectEmployee(person); setActiveNav('Employee editor') }}><td><span className="table-person"><span className="table-avatar">{person.FULL_NAME.split(' ').map((word) => word[0]).slice(-2).join('')}</span><strong>{person.FULL_NAME || 'Unnamed employee'}</strong></span></td><td>{person.POSITION || '—'}</td><td className="mono-cell">{person.EMPLOYEE_ID || '—'}</td><td>{person.PHONE_NUMBER || '—'}</td><td><span className="ready-pill"><Check size={12} /> Ready</span></td><td><button className="table-delete" title="Remove employee" aria-label={`Remove ${person.FULL_NAME || person.EMPLOYEE_ID}`} onClick={(event) => { event.stopPropagation(); void deleteEmployee(person) }}><Trash2 size={14} /></button></td></tr>)}</tbody></table></div><button className="roster-import" onClick={() => csvInput.current?.click()}><Plus size={14} /> Import another roster</button></div>
          <aside className="export-panel"><div className="export-panel-heading"><div className="export-orbit"><ArrowDownToLine size={18} /></div><div><h3>Ready to print</h3><span>Choose an output format</span></div></div><div className="format-list">{[{ format: 'AI', title: 'Adobe Illustrator', sub: 'Downloads .jsx; run in Illustrator to save .ai', icon: FileText, tag: 'JSX' }, { format: 'PDF', title: 'Print-ready PDF', sub: template?.kind === 'AI' ? 'Current preview page' : 'Print-sized PDF', icon: FileText }, { format: 'PNG', title: 'High-res PNG', sub: template?.kind === 'AI' ? 'Current preview page' : `${exportScale}× resolution`, icon: FileImage }, { format: 'SVG', title: 'Scalable vector', sub: 'Best for digital use', icon: Activity }].map(({ format, title, sub, icon: Icon, tag }) => <button className="format-option" key={format} disabled={(format === 'SVG' && (template?.kind === 'AI' || template?.kind === 'PDF')) || exporting} onClick={() => void exportFile(format)}><span className="format-icon"><Icon size={16} /></span><span className="format-copy"><strong>{title}</strong><small>{sub}</small></span>{tag && <span className="format-tag">{tag}</span>}<ChevronRight size={14} /></button>)}</div><button className="bulk-export" onClick={() => void exportFile('ZIP')}><FileArchive size={16} /> {template?.kind === 'AI' ? `Export ${employees.length} JSX bridges as ZIP` : `Export all ${employees.length} as ZIP`} <ArrowDownToLine size={15} /></button><div className="export-footnote"><ShieldCheck size={13} /> Files processed locally in your browser</div></aside>
          <aside className="history-panel"><div className="history-heading"><h3>Recent exports</h3><button title="View export history" onClick={() => setActiveNav('Export history')}><History size={15} /></button></div>{history.length ? history.slice(0, 5).map((entry, index) => <div className="history-item" key={`${entry}-${index}`}><span className="history-file"><FileText size={14} /></span><span>{entry}</span></div>) : <div className="history-empty"><History size={19} /><span>Your exports will appear here</span></div>}<button className="history-link" onClick={() => setActiveNav('Export history')}>View export history <ChevronRight size={13} /></button></aside>
        </section>
        <footer className="page-footer"><span><Activity size={13} /> FIELDNOTES STUDIO <span className="footer-sep">/</span> DESIGNED FOR PEOPLE OPS</span><span>v1.0.0 <span className="footer-sep">·</span> <button onClick={() => setNotice('Files are processed in the browser first. Stored templates can be removed from Template management.')}>Privacy & security</button></span></footer>
        </>
        ) : renderNavigationPage()}
      </main>
      <div className="print-sheet" style={{ '--print-columns': String(printColumns) } as CardStyleVariables} aria-hidden={!printingSheet}>
        {printSheetUrls.map((url, index) => <div className="print-sheet-card" key={`${url}-${index}`} style={{ aspectRatio: template ? `${template.width}/${template.height}` : '1050/600' }}><img src={url} alt={`Employee card ${index + 1}`} /></div>)}
      </div>
      <div className="card-print-pages" aria-hidden={!printingCardSides}>
        {cardPrintUrls.map((url, index) => <div className="card-print-page" key={`${url}-${index}`}><img src={url} alt={`Employee card side ${index + 1}`} /></div>)}
      </div>
      <input ref={fileInput} className="hidden-input" type="file" accept=".svg,.pdf,.ai,image/svg+xml,application/pdf" onChange={(event) => { const file = event.target.files?.[0]; if (file) void saveTemplate(file); event.target.value = '' }} />
      <input ref={photoInput} className="hidden-input" type="file" accept="image/jpeg,image/png" onChange={importPhoto} />
      <input ref={bulkPhotoInput} className="hidden-input" type="file" multiple accept="image/jpeg,image/png" onChange={(event) => void importBulkPhotos(event)} />
      <input ref={csvInput} className="hidden-input" type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={(event) => void importRoster(event)} />
      {openPanel && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpenPanel(null) }}><section className="action-dialog" role="dialog" aria-modal="true" aria-labelledby="action-dialog-title">
        <div className="action-dialog-heading"><h2 id="action-dialog-title">{openPanel === 'help' ? 'Help & shortcuts' : openPanel === 'notifications' ? 'Notifications' : openPanel === 'employee-options' ? 'Employee options' : 'Preview options'}</h2><button className="icon-button" aria-label="Close dialog" onClick={() => setOpenPanel(null)}><X size={18} /></button></div>
        {openPanel === 'help' && <div className="dialog-content"><p>Edit employee details on the left and review the live card preview on the right.</p><ul><li><kbd>Ctrl</kbd> + <kbd>Z</kbd> undo an edit</li><li><kbd>Ctrl</kbd> + <kbd>Y</kbd> redo an edit</li><li><kbd>Ctrl</kbd> + <kbd>P</kbd> print the current preview</li></ul><button className="button-secondary" onClick={() => { setOpenPanel(null); setActiveNav('Upload template'); fileInput.current?.click() }}>Upload a template</button></div>}
        {openPanel === 'notifications' && <div className="dialog-content">{exportRecords.length ? <><p>Latest saved export activity:</p>{exportRecords.slice(0, 5).map((record) => <div className="notification-row" key={record.id}><Check size={15} /><span><strong>{record.employee} · {record.format}</strong><small>{new Date(record.createdAt).toLocaleString()}</small></span></div>)}</> : <div className="workspace-empty"><Bell size={22} /><strong>You are all caught up</strong><span>New exports and workspace notices will appear here.</span></div>}</div>}
        {openPanel === 'employee-options' && <div className="dialog-content dialog-actions"><p>Actions for {employee.FULL_NAME || 'this employee'}.</p><button onClick={() => { const copy = { ...employee, EMPLOYEE_ID: `${employee.EMPLOYEE_ID || 'EMP'}-COPY-${Date.now().toString().slice(-4)}` }; setEmployees((current) => [...current, copy]); selectEmployee(copy); setOpenPanel(null); setNotice('Employee duplicated.') }}><Copy size={15} /> Duplicate employee</button><button onClick={() => { setEmployee({ ...initialEmployee, PHOTO: '' }); setSourcePhoto(''); setPhotoZoom(1); setPhotoOffset({ x: 0, y: 0 }); setPhotoAdjustments(defaultPhotoAdjustments); setOpenPanel(null); setNotice('Editor fields reset. Save changes to update the roster.') }}><RotateCcw size={15} /> Reset editor fields</button></div>}
        {openPanel === 'preview-options' && <div className="dialog-content dialog-actions"><button onClick={() => { setZoom(100); setOpenPanel(null) }}><ZoomIn size={15} /> Fit preview to screen (100%)</button><label><span>Show grid guides</span><input type="checkbox" checked={showGridGuides} onChange={(event) => setShowGridGuides(event.target.checked)} /></label><label><span>Show safe area</span><input type="checkbox" checked={showSafeArea} onChange={(event) => setShowSafeArea(event.target.checked)} /></label>{showSafeArea && <label><span>Safe-area inset: {safeAreaInset}%</span><input type="range" min="2" max="15" value={safeAreaInset} onChange={(event) => setSafeAreaInset(Number(event.target.value))} /></label>}<button onClick={() => { setShowOriginal(false); setOpenPanel(null) }}><ArrowLeftRight size={15} /> Show edited preview</button></div>}
      </section></div>}
      {notice && <div className="toast"><Check size={16} />{notice}<button onClick={() => setNotice('')} title="Dismiss"><X size={15} /></button></div>}
    </div>
  )
}

export default App
