"use client";

import { useLanguage } from "@/components/providers/LanguageProvider";

interface PrintProjectTemplateProps {
  project: any;
  offer?: any;
  order?: any;
}

export function PrintProjectTemplate({ project, offer, order }: PrintProjectTemplateProps) {
  const { t, locale } = useLanguage();
  const spec = project.specifications?.[0];
  const isRTL = locale === 'ar';

  return (
    <div className="print-content" dir={isRTL ? 'rtl' : 'ltr'}>
      {/* Professional Header with Branding */}
      <div className="print-header" style={{
        background: 'linear-gradient(135deg, #1e40af 0%, #3b82f6 100%)',
        color: 'white',
        padding: '30px',
        marginBottom: '30px',
        borderRadius: '8px',
        position: 'relative',
        overflow: 'hidden'
      }}>
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '20px' }}>
            <div>
              <h1 style={{ 
                fontSize: '32px', 
                fontWeight: 'bold', 
                margin: '0 0 8px 0',
                letterSpacing: '-0.5px'
              }}>
                Montra
              </h1>
              <p style={{ 
                fontSize: '13px', 
                opacity: 0.9,
                margin: 0,
                fontWeight: '300'
              }}>
                {t.footer.description}
              </p>
            </div>
            <div style={{ textAlign: isRTL ? 'left' : 'right' }}>
              <div style={{
                background: 'rgba(255,255,255,0.2)',
                padding: '8px 16px',
                borderRadius: '20px',
                fontSize: '11px',
                fontWeight: '600',
                textTransform: 'uppercase',
                letterSpacing: '0.5px'
              }}>
                {order ? t.projectDetails.projectOrder.title : t.projectDetails.title}
              </div>
              <p style={{ 
                fontSize: '11px', 
                opacity: 0.8,
                margin: '8px 0 0 0'
              }}>
                {new Date().toLocaleDateString(isRTL ? 'ar-EG' : 'en-US', {
                  year: 'numeric',
                  month: 'long',
                  day: 'numeric',
                })}
              </p>
            </div>
          </div>
          
          <div style={{
            borderTop: '1px solid rgba(255,255,255,0.3)',
            paddingTop: '20px',
            marginTop: '10px'
          }}>
            <h2 style={{ 
              fontSize: '24px', 
              fontWeight: '600',
              margin: '0 0 5px 0'
            }}>
              {project.name}
            </h2>
            {project.description && (
              <p style={{ 
                fontSize: '13px', 
                opacity: 0.9,
                margin: 0,
                lineHeight: '1.5'
              }}>
                {project.description}
              </p>
            )}
          </div>
        </div>
        
        {/* Decorative Background Pattern */}
        <div style={{
          position: 'absolute',
          top: '-50px',
          right: isRTL ? 'auto' : '-50px',
          left: isRTL ? '-50px' : 'auto',
          width: '200px',
          height: '200px',
          background: 'rgba(255,255,255,0.1)',
          borderRadius: '50%',
          zIndex: 0
        }}></div>
      </div>

      {/* Project Information */}
      <div className="print-section" style={{
        background: '#f8fafc',
        padding: '20px',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
        marginBottom: '20px'
      }}>
        <h2 style={{
          fontSize: '18px',
          fontWeight: '700',
          color: '#1e293b',
          marginBottom: '15px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <span style={{
            width: '4px',
            height: '20px',
            background: '#3b82f6',
            borderRadius: '2px'
          }}></span>
          {t.projectDetails.title}
        </h2>
        
        <div className="print-grid" style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: '15px',
          marginTop: '15px'
        }}>
          <div className="print-grid-item" style={{
            background: 'white',
            padding: '15px',
            borderRadius: '6px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
          }}>
            <label style={{
              fontSize: '11px',
              fontWeight: '600',
              color: '#64748b',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              display: 'block',
              marginBottom: '6px'
            }}>
              {t.projectDetails.buildings}
            </label>
            <span style={{
              fontSize: '20px',
              fontWeight: '700',
              color: '#1e293b',
              display: 'block'
            }}>
              {project.buildingsCount}
            </span>
          </div>
          
          <div className="print-grid-item" style={{
            background: 'white',
            padding: '15px',
            borderRadius: '6px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
          }}>
            <label style={{
              fontSize: '11px',
              fontWeight: '600',
              color: '#64748b',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              display: 'block',
              marginBottom: '6px'
            }}>
              {t.projectDetails.floorsPerBuilding}
            </label>
            <span style={{
              fontSize: '20px',
              fontWeight: '700',
              color: '#1e293b',
              display: 'block'
            }}>
              {project.floorsPerBuilding}
            </span>
          </div>
          
          <div className="print-grid-item" style={{
            background: 'white',
            padding: '15px',
            borderRadius: '6px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
          }}>
            <label style={{
              fontSize: '11px',
              fontWeight: '600',
              color: '#64748b',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              display: 'block',
              marginBottom: '6px'
            }}>
              {t.projectDetails.elevators}
            </label>
            <span style={{
              fontSize: '20px',
              fontWeight: '700',
              color: '#1e293b',
              display: 'block'
            }}>
              {project.elevatorsCount}
            </span>
          </div>
          
          <div className="print-grid-item" style={{
            background: 'white',
            padding: '15px',
            borderRadius: '6px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
          }}>
            <label style={{
              fontSize: '11px',
              fontWeight: '600',
              color: '#64748b',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              display: 'block',
              marginBottom: '6px'
            }}>
              {t.orders.orderStatus}
            </label>
            <span style={{
              fontSize: '14px',
              fontWeight: '600',
              color: '#3b82f6',
              display: 'inline-block',
              background: '#dbeafe',
              padding: '4px 12px',
              borderRadius: '12px'
            }}>
              {project.status}
            </span>
          </div>
        </div>
      </div>

      {/* Specifications */}
      {spec && (
        <div className="print-section" style={{
          background: '#fefce8',
          padding: '20px',
          borderRadius: '8px',
          border: '1px solid #fde047',
          marginBottom: '20px'
        }}>
          <h2 style={{
            fontSize: '18px',
            fontWeight: '700',
            color: '#854d0e',
            marginBottom: '15px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <span style={{
              width: '4px',
              height: '20px',
              background: '#eab308',
              borderRadius: '2px'
            }}></span>
            {t.projectDetails.specification}
          </h2>
          
          <div className="print-grid" style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '12px',
            marginTop: '15px'
          }}>
            <div style={{
              background: 'white',
              padding: '12px',
              borderRadius: '6px',
              border: '1px solid #fde047'
            }}>
              <label style={{
                fontSize: '10px',
                fontWeight: '600',
                color: '#92400e',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '4px'
              }}>
                {t.projectDetails.capacity}
              </label>
              <span style={{
                fontSize: '16px',
                fontWeight: '700',
                color: '#854d0e',
                display: 'block'
              }}>
                {spec.capacityKg} kg
              </span>
            </div>
            
            <div style={{
              background: 'white',
              padding: '12px',
              borderRadius: '6px',
              border: '1px solid #fde047'
            }}>
              <label style={{
                fontSize: '10px',
                fontWeight: '600',
                color: '#92400e',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '4px'
              }}>
                {t.projectDetails.speed}
              </label>
              <span style={{
                fontSize: '16px',
                fontWeight: '700',
                color: '#854d0e',
                display: 'block'
              }}>
                {spec.speedMps} m/s
              </span>
            </div>
            
            <div style={{
              background: 'white',
              padding: '12px',
              borderRadius: '6px',
              border: '1px solid #fde047'
            }}>
              <label style={{
                fontSize: '10px',
                fontWeight: '600',
                color: '#92400e',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '4px'
              }}>
                {t.projectDetails.stops}
              </label>
              <span style={{
                fontSize: '16px',
                fontWeight: '700',
                color: '#854d0e',
                display: 'block'
              }}>
                {spec.stops}
              </span>
            </div>
            
            <div style={{
              background: 'white',
              padding: '12px',
              borderRadius: '6px',
              border: '1px solid #fde047'
            }}>
              <label style={{
                fontSize: '10px',
                fontWeight: '600',
                color: '#92400e',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '4px'
              }}>
                {t.projectDetails.door}
              </label>
              <span style={{
                fontSize: '14px',
                fontWeight: '600',
                color: '#854d0e',
                display: 'block'
              }}>
                {spec.doorType}
              </span>
            </div>
            
            <div style={{
              background: 'white',
              padding: '12px',
              borderRadius: '6px',
              border: '1px solid #fde047'
            }}>
              <label style={{
                fontSize: '10px',
                fontWeight: '600',
                color: '#92400e',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '4px'
              }}>
                {t.projectDetails.machine}
              </label>
              <span style={{
                fontSize: '14px',
                fontWeight: '600',
                color: '#854d0e',
                display: 'block'
              }}>
                {spec.machineType}
              </span>
            </div>
            
            <div style={{
              background: 'white',
              padding: '12px',
              borderRadius: '6px',
              border: '1px solid #fde047'
            }}>
              <label style={{
                fontSize: '10px',
                fontWeight: '600',
                color: '#92400e',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '4px'
              }}>
                {t.projectDetails.control}
              </label>
              <span style={{
                fontSize: '14px',
                fontWeight: '600',
                color: '#854d0e',
                display: 'block'
              }}>
                {spec.controlType}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Bill of Materials */}
      {project.bomItems && project.bomItems.length > 0 && (
        <div className="print-section" style={{
          marginBottom: '20px'
        }}>
          <h2 style={{
            fontSize: '18px',
            fontWeight: '700',
            color: '#1e293b',
            marginBottom: '15px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <span style={{
              width: '4px',
              height: '20px',
              background: '#10b981',
              borderRadius: '2px'
            }}></span>
            {t.projectDetails.bom.title}
          </h2>
          
          <div style={{
            background: 'white',
            borderRadius: '8px',
            overflow: 'hidden',
            border: '1px solid #e2e8f0',
            boxShadow: '0 1px 3px rgba(0,0,0,0.1)'
          }}>
            <table className="print-table" style={{
              width: '100%',
              borderCollapse: 'collapse'
            }}>
              <thead>
                <tr style={{
                  background: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)',
                  color: 'white'
                }}>
                  <th style={{
                    padding: '12px 16px',
                    textAlign: isRTL ? 'right' : 'left',
                    fontSize: '11px',
                    fontWeight: '600',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    width: '40px'
                  }}>#</th>
                  <th style={{
                    padding: '12px 16px',
                    textAlign: isRTL ? 'right' : 'left',
                    fontSize: '11px',
                    fontWeight: '600',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
                  }}>{t.projectDetails.bomTable.item}</th>
                  <th style={{
                    padding: '12px 16px',
                    textAlign: isRTL ? 'right' : 'left',
                    fontSize: '11px',
                    fontWeight: '600',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px'
                  }}>{t.projectDetails.bomTable.category}</th>
                  <th style={{
                    padding: '12px 16px',
                    textAlign: 'center',
                    fontSize: '11px',
                    fontWeight: '600',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    width: '100px'
                  }}>{t.projectDetails.bomTable.quantity}</th>
                  <th style={{
                    padding: '12px 16px',
                    textAlign: 'center',
                    fontSize: '11px',
                    fontWeight: '600',
                    textTransform: 'uppercase',
                    letterSpacing: '0.5px',
                    width: '80px'
                  }}>{t.projectDetails.bomTable.unit}</th>
                </tr>
              </thead>
              <tbody>
                {project.bomItems.map((item: any, index: number) => (
                  <tr key={item.id} style={{
                    background: index % 2 === 0 ? '#f8fafc' : 'white',
                    borderBottom: '1px solid #e2e8f0'
                  }}>
                    <td style={{
                      padding: '12px 16px',
                      fontSize: '13px',
                      color: '#64748b',
                      fontWeight: '600'
                    }}>{index + 1}</td>
                    <td style={{
                      padding: '12px 16px',
                      fontSize: '13px',
                      color: '#1e293b',
                      fontWeight: '500'
                    }}>
                      {isRTL && item.item?.nameAr ? item.item.nameAr : item.item?.name || t.projectDetails.bomTable.unknownItem}
                    </td>
                    <td style={{
                      padding: '12px 16px',
                      fontSize: '12px',
                      color: '#64748b'
                    }}>
                      {isRTL && item.item?.category?.nameAr ? item.item.category.nameAr : item.item?.category?.name || '-'}
                    </td>
                    <td style={{
                      padding: '12px 16px',
                      fontSize: '14px',
                      color: '#1e293b',
                      fontWeight: '600',
                      textAlign: 'center'
                    }}>{item.quantity}</td>
                    <td style={{
                      padding: '12px 16px',
                      fontSize: '12px',
                      color: '#64748b',
                      textAlign: 'center'
                    }}>{isRTL ? ({ PCS: 'قطعة', SET: 'طقم', M: 'متر', KG: 'كجم' }[String(item.unit).toUpperCase()] || item.unit || 'قطعة') : item.unit || 'pcs'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Accepted Offer */}
      {offer && (
        <div className="print-section" style={{
          background: 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)',
          padding: '20px',
          borderRadius: '8px',
          border: '2px solid #10b981',
          marginBottom: '20px'
        }}>
          <h2 style={{
            fontSize: '18px',
            fontWeight: '700',
            color: '#065f46',
            marginBottom: '15px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <span style={{
              width: '24px',
              height: '24px',
              background: '#10b981',
              borderRadius: '50%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'white',
              fontSize: '14px'
            }}>✓</span>
            {t.projectDetails.acceptedSupplier.title}
          </h2>
          
          <div className="print-grid" style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '12px',
            marginBottom: '15px'
          }}>
            <div style={{
              background: 'white',
              padding: '15px',
              borderRadius: '6px',
              border: '1px solid #10b981'
            }}>
              <label style={{
                fontSize: '11px',
                fontWeight: '600',
                color: '#065f46',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '6px'
              }}>
                {t.projectDetails.offerList.supplier}
              </label>
              <span style={{
                fontSize: '16px',
                fontWeight: '700',
                color: '#047857',
                display: 'block'
              }}>
                {offer.trader?.companyName || '-'}
              </span>
            </div>
            
            <div style={{
              background: 'white',
              padding: '15px',
              borderRadius: '6px',
              border: '1px solid #10b981'
            }}>
              <label style={{
                fontSize: '11px',
                fontWeight: '600',
                color: '#065f46',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '6px'
              }}>
                {t.projectDetails.offerList.totalPrice}
              </label>
              <span style={{
                fontSize: '18px',
                fontWeight: '700',
                color: '#047857',
                display: 'block'
              }}>
                {offer.totalPrice?.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {offer.currency || 'EGP'}
              </span>
            </div>
            
            <div style={{
              background: 'white',
              padding: '15px',
              borderRadius: '6px',
              border: '1px solid #10b981'
            }}>
              <label style={{
                fontSize: '11px',
                fontWeight: '600',
                color: '#065f46',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '6px'
              }}>
                {t.projectDetails.offerList.delivery}
              </label>
              <span style={{
                fontSize: '18px',
                fontWeight: '700',
                color: '#047857',
                display: 'block'
              }}>
                {offer.deliveryDays} {t.projectDetails.offerList.days}
              </span>
            </div>
          </div>
          
          {offer.items && offer.items.length > 0 && (
            <>
              <h3 style={{
                fontSize: '14px',
                fontWeight: '600',
                color: '#065f46',
                marginTop: '20px',
                marginBottom: '10px'
              }}>
                {t.projectDetails.offerList.itemsBreakdown}
              </h3>
              
              <div style={{
                background: 'white',
                borderRadius: '6px',
                overflow: 'hidden',
                border: '1px solid #10b981'
              }}>
                <table className="print-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#047857', color: 'white' }}>
                      <th style={{
                        padding: '10px 12px',
                        textAlign: isRTL ? 'right' : 'left',
                        fontSize: '10px',
                        fontWeight: '600',
                        textTransform: 'uppercase'
                      }}>{t.projectDetails.bomTable.item}</th>
                      <th style={{
                        padding: '10px 12px',
                        textAlign: 'center',
                        fontSize: '10px',
                        fontWeight: '600',
                        textTransform: 'uppercase',
                        width: '80px'
                      }}>{t.projectDetails.offerList.qty}</th>
                      <th style={{
                        padding: '10px 12px',
                        textAlign: isRTL ? 'left' : 'right',
                        fontSize: '10px',
                        fontWeight: '600',
                        textTransform: 'uppercase',
                        width: '120px'
                      }}>{t.projectDetails.offerList.unitPrice}</th>
                      <th style={{
                        padding: '10px 12px',
                        textAlign: isRTL ? 'left' : 'right',
                        fontSize: '10px',
                        fontWeight: '600',
                        textTransform: 'uppercase',
                        width: '120px'
                      }}>{t.projectDetails.offerList.total}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {offer.items.map((item: any, idx: number) => (
                      <tr key={item.id} style={{
                        background: idx % 2 === 0 ? '#f0fdf4' : 'white',
                        borderBottom: '1px solid #d1fae5'
                      }}>
                        <td style={{
                          padding: '10px 12px',
                          fontSize: '12px',
                          color: '#065f46'
                        }}>
                          {isRTL && item.item?.nameAr ? item.item.nameAr : item.item?.name || '-'}
                        </td>
                        <td style={{
                          padding: '10px 12px',
                          fontSize: '12px',
                          color: '#065f46',
                          textAlign: 'center',
                          fontWeight: '600'
                        }}>{item.quantity}</td>
                        <td style={{
                          padding: '10px 12px',
                          fontSize: '12px',
                          color: '#065f46',
                          textAlign: isRTL ? 'left' : 'right'
                        }}>{item.unitPrice?.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {offer.currency || 'EGP'}</td>
                        <td style={{
                          padding: '10px 12px',
                          fontSize: '13px',
                          color: '#047857',
                          textAlign: isRTL ? 'left' : 'right',
                          fontWeight: '600'
                        }}>{item.totalPrice?.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {offer.currency || 'EGP'}</td>
                      </tr>
                    ))}
                    <tr style={{ background: '#047857', color: 'white' }}>
                      <td colSpan={3} style={{
                        padding: '12px',
                        fontSize: '13px',
                        fontWeight: '600',
                        textAlign: isRTL ? 'left' : 'right'
                      }}>
                        {t.projectDetails.offerList.total}:
                      </td>
                      <td style={{
                        padding: '12px',
                        fontSize: '16px',
                        fontWeight: '700',
                        textAlign: isRTL ? 'left' : 'right'
                      }}>
                        {offer.totalPrice?.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {offer.currency || 'EGP'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Project Order */}
      {order && (
        <div className="print-section" style={{
          background: '#eff6ff',
          padding: '20px',
          borderRadius: '8px',
          border: '1px solid #3b82f6',
          marginBottom: '20px'
        }}>
          <h2 style={{
            fontSize: '18px',
            fontWeight: '700',
            color: '#1e40af',
            marginBottom: '15px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px'
          }}>
            <span style={{
              width: '4px',
              height: '20px',
              background: '#3b82f6',
              borderRadius: '2px'
            }}></span>
            {t.projectDetails.projectOrder.title}
          </h2>
          
          <div className="print-grid" style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '12px',
            marginBottom: '15px'
          }}>
            <div style={{
              background: 'white',
              padding: '15px',
              borderRadius: '6px',
              border: '1px solid #3b82f6'
            }}>
              <label style={{
                fontSize: '11px',
                fontWeight: '600',
                color: '#1e40af',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '6px'
              }}>
                {t.orders.orderNumber}
              </label>
              <span style={{
                fontSize: '16px',
                fontWeight: '700',
                color: '#1e40af',
                display: 'block'
              }}>
                {order.orderNumber}
              </span>
            </div>
            
            <div style={{
              background: 'white',
              padding: '15px',
              borderRadius: '6px',
              border: '1px solid #3b82f6'
            }}>
              <label style={{
                fontSize: '11px',
                fontWeight: '600',
                color: '#1e40af',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '6px'
              }}>
                {t.orders.orderStatus}
              </label>
              <span style={{
                fontSize: '14px',
                fontWeight: '600',
                color: '#3b82f6',
                display: 'inline-block',
                background: '#dbeafe',
                padding: '4px 12px',
                borderRadius: '12px'
              }}>
                {order.status}
              </span>
            </div>
            
            <div style={{
              background: 'white',
              padding: '15px',
              borderRadius: '6px',
              border: '1px solid #3b82f6'
            }}>
              <label style={{
                fontSize: '11px',
                fontWeight: '600',
                color: '#1e40af',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '6px'
              }}>
                {t.projectDetails.projectOrder.createdOn}
              </label>
              <span style={{
                fontSize: '14px',
                fontWeight: '600',
                color: '#1e40af',
                display: 'block'
              }}>
                {new Date(order.createdAt).toLocaleDateString(isRTL ? 'ar-EG' : 'en-US')}
              </span>
            </div>
            
            <div style={{
              background: 'white',
              padding: '15px',
              borderRadius: '6px',
              border: '1px solid #3b82f6'
            }}>
              <label style={{
                fontSize: '11px',
                fontWeight: '600',
                color: '#1e40af',
                textTransform: 'uppercase',
                display: 'block',
                marginBottom: '6px'
              }}>
                {t.projectDetails.projectOrder.totalAmount}
              </label>
              <span style={{
                fontSize: '18px',
                fontWeight: '700',
                color: '#1e40af',
                display: 'block'
              }}>
                {order.total?.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {order.currency || 'EGP'}
              </span>
            </div>
          </div>

          {order.items && order.items.length > 0 && (
            <>
              <h3 style={{
                fontSize: '14px',
                fontWeight: '600',
                color: '#1e40af',
                marginTop: '20px',
                marginBottom: '10px'
              }}>
                {t.projectDetails.projectOrder.orderItems}
              </h3>
              
              <div style={{
                background: 'white',
                borderRadius: '6px',
                overflow: 'hidden',
                border: '1px solid #3b82f6'
              }}>
                <table className="print-table" style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#1e40af', color: 'white' }}>
                      <th style={{
                        padding: '10px 12px',
                        textAlign: isRTL ? 'right' : 'left',
                        fontSize: '10px',
                        fontWeight: '600',
                        textTransform: 'uppercase'
                      }}>{t.projectDetails.projectOrder.item}</th>
                      <th style={{
                        padding: '10px 12px',
                        textAlign: 'center',
                        fontSize: '10px',
                        fontWeight: '600',
                        textTransform: 'uppercase',
                        width: '80px'
                      }}>{t.projectDetails.projectOrder.quantity}</th>
                      <th style={{
                        padding: '10px 12px',
                        textAlign: isRTL ? 'left' : 'right',
                        fontSize: '10px',
                        fontWeight: '600',
                        textTransform: 'uppercase',
                        width: '120px'
                      }}>{t.projectDetails.projectOrder.unitPrice}</th>
                      <th style={{
                        padding: '10px 12px',
                        textAlign: isRTL ? 'left' : 'right',
                        fontSize: '10px',
                        fontWeight: '600',
                        textTransform: 'uppercase',
                        width: '120px'
                      }}>{t.projectDetails.projectOrder.total}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.items.map((item: any, idx: number) => (
                      <tr key={item.id} style={{
                        background: idx % 2 === 0 ? '#eff6ff' : 'white',
                        borderBottom: '1px solid #dbeafe'
                      }}>
                        <td style={{
                          padding: '10px 12px',
                          fontSize: '12px',
                          color: '#1e40af'
                        }}>
                          {isRTL && item.item?.nameAr ? item.item.nameAr : item.item?.name || '-'}
                        </td>
                        <td style={{
                          padding: '10px 12px',
                          fontSize: '12px',
                          color: '#1e40af',
                          textAlign: 'center',
                          fontWeight: '600'
                        }}>{item.quantity}</td>
                        <td style={{
                          padding: '10px 12px',
                          fontSize: '12px',
                          color: '#1e40af',
                          textAlign: isRTL ? 'left' : 'right'
                        }}>{item.unitPrice?.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {order.currency || 'EGP'}</td>
                        <td style={{
                          padding: '10px 12px',
                          fontSize: '13px',
                          color: '#1e40af',
                          textAlign: isRTL ? 'left' : 'right',
                          fontWeight: '600'
                        }}>{item.totalPrice?.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {order.currency || 'EGP'}</td>
                      </tr>
                    ))}
                    <tr style={{ background: '#1e40af', color: 'white' }}>
                      <td colSpan={3} style={{
                        padding: '12px',
                        fontSize: '13px',
                        fontWeight: '600',
                        textAlign: isRTL ? 'left' : 'right'
                      }}>
                        {t.projectDetails.projectOrder.total}:
                      </td>
                      <td style={{
                        padding: '12px',
                        fontSize: '16px',
                        fontWeight: '700',
                        textAlign: isRTL ? 'left' : 'right'
                      }}>
                        {order.total?.toLocaleString("en-EG", { maximumFractionDigits: 0 })} {order.currency || 'EGP'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {/* Footer */}
      <div className="print-footer" style={{
        marginTop: '40px',
        paddingTop: '20px',
        borderTop: '2px solid #e2e8f0',
        textAlign: 'center'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '15px',
          flexWrap: 'wrap',
          gap: '10px'
        }}>
          <div style={{ textAlign: isRTL ? 'right' : 'left' }}>
            <p style={{
              fontSize: '16px',
              fontWeight: '700',
              color: '#1e40af',
              margin: '0 0 5px 0'
            }}>
              Montra
            </p>
            <p style={{
              fontSize: '11px',
              color: '#64748b',
              margin: 0
            }}>
              {t.footer.description}
            </p>
          </div>
          
          <div style={{ textAlign: isRTL ? 'left' : 'right' }}>
            <p style={{
              fontSize: '10px',
              color: '#94a3b8',
              margin: '0 0 3px 0'
            }}>
              {t.footer.allRightsReserved} © {new Date().getFullYear()}
            </p>
            <p style={{
              fontSize: '10px',
              color: '#cbd5e1',
              margin: 0
            }}>
              Printed on {new Date().toLocaleDateString(isRTL ? 'ar-EG' : 'en-US')} at {new Date().toLocaleTimeString(isRTL ? 'ar-EG' : 'en-US')}
            </p>
          </div>
        </div>
        
        <div style={{
          background: 'linear-gradient(90deg, transparent, #e2e8f0, transparent)',
          height: '1px',
          margin: '15px 0'
        }}></div>
        
        <p style={{
          fontSize: '9px',
          color: '#94a3b8',
          margin: 0,
          fontStyle: 'italic'
        }}>
          This is a computer-generated document. No signature is required.
        </p>
      </div>
    </div>
  );
}
