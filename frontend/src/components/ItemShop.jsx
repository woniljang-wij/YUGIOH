import React, { useEffect, useRef, useState } from 'react';
import AttendanceConfirmDialog from './AttendanceConfirmDialog.jsx';
import AttendanceRewardDialog from './AttendanceRewardDialog.jsx';
import GameTopBar from './GameTopBar.jsx';
import { createRandomUuid } from '../utils/randomUuid.js';
import { AVATAR_CATALOG } from '../utils/avatarCatalog.js';

const DEFAULT_ITEM_ID = 'rename_card';
const DEFAULT_ITEM_SHOP_CATALOG = {
  [DEFAULT_ITEM_ID]: {
    id: DEFAULT_ITEM_ID,
    name: 'Thẻ Đổi Tên',
    description: 'Dùng để thay đổi tên tài khoản người chơi.',
    image: 'assets/images/items/rename-card.webp',
    unit_price: 500,
    currency: 'gems',
    max_quantity: 2147483,
    max_inventory: 2147483647
  },
  ...Object.fromEntries(
    AVATAR_CATALOG.map((avatar) => [
      avatar.id,
      {
        id: avatar.id,
        name: avatar.name,
        description: avatar.description,
        image: avatar.image,
        unit_price: avatar.price,
        currency: 'gold',
        max_quantity: 1,
        max_inventory: 1,
        kind: 'avatar'
      }
    ])
  )
};
const formatCurrency = (value) => new Intl.NumberFormat('vi-VN').format(value ?? 0);

async function shopRequest(url, options) {
  const response = await fetch(url, { credentials: 'same-origin', ...options });
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Máy chủ không trả về dữ liệu Shop Vật Phẩm hợp lệ.');
  }
  if (!response.ok) throw new Error(result.error || 'Không thể hoàn tất giao dịch Shop Vật Phẩm.');
  return result;
}

function currencyMeta(currency) {
  if (currency === 'gold') {
    return { label: 'Vàng', icon: '/assets/images/currency/gold.webp' };
  }
  return { label: 'Gem', icon: '/assets/images/currency/gem.webp' };
}

function ItemShop({
  open,
  wallet,
  inventory,
  itemShopCatalog = null,
  onWalletChange,
  onInventoryChange,
  onClose
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [serverItemCatalog, setServerItemCatalog] = useState(null);
  const [selectedItemId, setSelectedItemId] = useState(DEFAULT_ITEM_ID);
  const [quantity, setQuantity] = useState(1);
  const [detailOpen, setDetailOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [purchasing, setPurchasing] = useState(false);
  const [celebration, setCelebration] = useState(null);
  const purchaseRequest = useRef(null);

  const catalogMap = serverItemCatalog || itemShopCatalog || DEFAULT_ITEM_SHOP_CATALOG;
  const products = Object.values(catalogMap);
  const activeProduct = catalogMap[selectedItemId] || products[0];
  const itemId = activeProduct?.id || DEFAULT_ITEM_ID;
  const itemName = activeProduct?.name || 'Vật phẩm';
  const itemDescription = activeProduct?.description || '';
  const itemImage = activeProduct?.image || 'assets/images/items/rename-card.webp';
  const unitPrice = Number(activeProduct?.unit_price);
  const currency = activeProduct?.currency === 'gold' ? 'gold' : 'gems';
  const cMeta = currencyMeta(currency);
  const maxQuantity = Number(activeProduct?.max_quantity) || 1;
  const maxInventory = Number(activeProduct?.max_inventory) || 2147483647;
  const pricingReady = Number.isFinite(unitPrice) && unitPrice > 0 && maxQuantity > 0;

  const ownedQuantity = inventory.find((item) => item.id === itemId)?.quantity || 0;
  const walletBalance = currency === 'gold' ? (Number(wallet?.gold) || 0) : (Number(wallet?.gems) || 0);
  const affordableQuantity = pricingReady
    ? Math.min(
      Math.floor(walletBalance / unitPrice),
      maxQuantity,
      Math.max(0, maxInventory - ownedQuantity)
    )
    : 0;
  const sliderMax = Math.max(1, affordableQuantity);
  const totalPrice = pricingReady ? quantity * unitPrice : 0;
  const isSingleOwnership = maxInventory === 1;
  const alreadyOwned = isSingleOwnership && ownedQuantity >= 1;

  const closeDetail = () => {
    if (!purchasing) {
      setConfirmOpen(false);
      setDetailOpen(false);
      setError('');
    }
  };

  useEffect(() => {
    if (!open) return undefined;
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([shopRequest('/api/wallet'), shopRequest('/api/inventory')])
      .then(([walletResult, inventoryResult]) => {
        if (!active) return;
        if (!walletResult.wallet || !Array.isArray(inventoryResult.inventory)) {
          throw new Error('Dữ liệu cửa hàng hoặc túi đồ không đầy đủ.');
        }
        onWalletChange(walletResult.wallet);
        onInventoryChange(inventoryResult.inventory);
        if (inventoryResult.item_shop) {
          setServerItemCatalog(inventoryResult.item_shop);
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.message || 'Không thể tải Shop Vật Phẩm.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, onWalletChange, onInventoryChange]);

  useEffect(() => {
    setQuantity((current) => Math.min(Math.max(1, current), sliderMax));
  }, [sliderMax, selectedItemId]);

  useEffect(() => {
    if (!open) {
      setDetailOpen(false);
      setConfirmOpen(false);
      setCelebration(null);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      if (celebration) setCelebration(null);
      else if (confirmOpen && !purchasing) setConfirmOpen(false);
      else if (detailOpen && !purchasing) closeDetail();
      else if (!purchasing) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, celebration, confirmOpen, detailOpen, purchasing, onClose]);

  if (!open) return null;

  const confirmPurchase = async () => {
    if (purchasing || affordableQuantity < quantity || alreadyOwned) return;
    if (
      !purchaseRequest.current
      || purchaseRequest.current.itemId !== itemId
      || purchaseRequest.current.quantity !== quantity
    ) {
      purchaseRequest.current = {
        itemId,
        quantity,
        requestId: createRandomUuid()
      };
    }
    setPurchasing(true);
    setError('');
    try {
      const result = await shopRequest('/api/shop/items/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          item_id: itemId,
          quantity,
          request_id: purchaseRequest.current.requestId
        })
      });
      if (!result.wallet || !Array.isArray(result.inventory)) {
        throw new Error('Máy chủ chưa xác nhận đầy đủ kết quả mua hàng.');
      }
      onWalletChange(result.wallet);
      onInventoryChange(result.inventory);
      setConfirmOpen(false);
      setDetailOpen(false);
      purchaseRequest.current = null;
      setCelebration({
        message: `Mua ${itemName} thành công!`,
        rewards: [{
          kind: itemId,
          name: itemName,
          image: itemImage,
          amount: quantity
        }]
      });
    } catch (requestError) {
      setError(requestError.message || 'Không thể mua vật phẩm. Hãy kiểm tra kết nối máy chủ.');
      setConfirmOpen(false);
    } finally {
      setPurchasing(false);
    }
  };

  return (
    <>
      <section className="item-shop" role="dialog" aria-modal="true" aria-labelledby="itemShopTitle">
        <button className="item-shop__scrim" type="button" onClick={onClose} aria-label="Đóng Shop Vật Phẩm" />
        <div className="item-shop__screen">
          <GameTopBar
            title="Shop Vật Phẩm"
            titleId="itemShopTitle"
            onBack={onClose}
            backClassName="item-shop__back"
            backAriaLabel="Quay lại sảnh"
            wallet={wallet}
            active={open}
          />
          {error && <p className="item-shop__error" role="alert">{error}</p>}
          {loading && !products.length
            ? <p className="item-shop__status" role="status">Đang tải dữ liệu cửa hàng…</p>
            : <main className="item-shop__products">
              {products.map((product) => {
                const pCurrency = product.currency === 'gold' ? 'gold' : 'gems';
                const pMeta = currencyMeta(pCurrency);
                const pOwned = inventory.find((item) => item.id === product.id)?.quantity || 0;
                const pIsOwned = Number(product.max_inventory) === 1 && pOwned >= 1;
                return (
                  <button
                    key={product.id}
                    className={`item-shop__product${pIsOwned ? ' is-owned' : ''}`}
                    type="button"
                    disabled={pIsOwned}
                    onClick={() => {
                      setSelectedItemId(product.id);
                      setQuantity(1);
                      setError('');
                      setDetailOpen(true);
                    }}
                    aria-label={`Xem chi tiết ${product.name}`}
                  >
                    <span className="item-shop__artwork"><img src={`/${product.image}`} alt="" /></span>
                    <strong>{product.name}</strong>
                    <span className="item-shop__description">{product.description}</span>
                    <span className="item-shop__price">
                      <img src={pMeta.icon} alt="" />
                      {`${formatCurrency(product.unit_price)} ${pMeta.label}`}
                    </span>
                    <span className="item-shop__buy">{pIsOwned ? 'Đã sở hữu' : 'Mua'}</span>
                  </button>
                );
              })}
            </main>}
        </div>
      </section>

      {detailOpen && (
        <div className="item-shop__detail-layer">
          <button className="item-shop__detail-scrim" type="button" onClick={closeDetail} aria-label="Đóng chi tiết vật phẩm" />
          <section className="item-shop__detail" role="dialog" aria-modal="true" aria-labelledby="itemShopDetailTitle">
            <header className="item-shop__detail-header">
              <h2 id="itemShopDetailTitle">Chi tiết vật phẩm</h2>
              <button type="button" onClick={closeDetail} aria-label="Đóng">×</button>
            </header>
            {error && <p className="item-shop__detail-error" role="alert">{error}</p>}
            <div className="item-shop__item-info">
              <span className="item-shop__item-image"><img src={`/${itemImage}`} alt="" /></span>
              <div>
                <h3>{itemName}</h3>
                <p>{itemDescription}</p>
              </div>
            </div>
            {maxQuantity > 1 && (
              <div className="item-shop__quantity">
                <label htmlFor="itemShopQuantity">Số lượng: <strong>{quantity}</strong></label>
                <div className="item-shop__quantity-control">
                  <button type="button" aria-label="Giảm số lượng" disabled={quantity <= 1} onClick={() => setQuantity((value) => Math.max(1, value - 1))}>−</button>
                  <input
                    id="itemShopQuantity"
                    type="range"
                    min="1"
                    max={sliderMax}
                    step="1"
                    value={quantity}
                    onChange={(event) => setQuantity(Number(event.target.value))}
                    aria-valuetext={`${quantity} vật phẩm`}
                  />
                  <button type="button" aria-label="Tăng số lượng" disabled={quantity >= affordableQuantity} onClick={() => setQuantity((value) => Math.min(sliderMax, value + 1))}>+</button>
                </div>
                <small>Tối đa có thể mua: {formatCurrency(affordableQuantity)}</small>
              </div>
            )}
            <div className="item-shop__total">
              <span>Tổng thanh toán</span>
              <strong><img src={cMeta.icon} alt="" />{formatCurrency(totalPrice)} {cMeta.label}</strong>
            </div>
            {alreadyOwned && <p className="item-shop__insufficient" role="status">Bạn đã sở hữu vật phẩm này.</p>}
            {!alreadyOwned && affordableQuantity < 1 && (
              <p className="item-shop__insufficient" role="alert">Bạn không đủ {cMeta.label} để mua vật phẩm này.</p>
            )}
            <button
              className="item-shop__purchase"
              type="button"
              disabled={alreadyOwned || affordableQuantity < quantity || purchasing}
              onClick={() => setConfirmOpen(true)}
            >
              {alreadyOwned ? 'Đã sở hữu' : 'Mua'}
            </button>
          </section>
        </div>
      )}

      {confirmOpen && (
        <div className="attendance-modal item-shop__confirm-host">
          <AttendanceConfirmDialog
            panelClassName="item-shop__confirm"
            eyebrow="XÁC NHẬN GIAO DỊCH"
            title="Xác nhận mua hàng"
            titleId="itemShopConfirmTitle"
            cancelLabel="Hủy"
            confirmLabel="Xác nhận"
            pending={purchasing}
            confirmDisabled={alreadyOwned || affordableQuantity < quantity}
            onCancel={() => setConfirmOpen(false)}
            onConfirm={confirmPurchase}
          >
            <div className="item-shop__confirm-item">
              <img src={`/${itemImage}`} alt="" />
              <div><strong>{itemName} × {formatCurrency(quantity)}</strong><span>Bạn có chắc chắn muốn mua {formatCurrency(quantity)} {itemName} với giá {formatCurrency(totalPrice)} {cMeta.label} không?</span></div>
            </div>
            <div className="attendance-dialog__balance">
              <span>{cMeta.label} hiện có <b>{formatCurrency(walletBalance)}</b></span>
              <span>Còn lại <b>{formatCurrency(Math.max(0, walletBalance - totalPrice))}</b></span>
            </div>
          </AttendanceConfirmDialog>
        </div>
      )}

      {celebration && (
        <div className="attendance-modal item-shop__reward-host">
          <AttendanceRewardDialog celebration={celebration} onClose={() => setCelebration(null)} />
        </div>
      )}
    </>
  );
}

export default ItemShop;
