import { useEffect, useState } from 'react';
import {
  FileTextOutlined,
  InboxOutlined,
  PaperClipOutlined,
  SendOutlined,
} from '@ant-design/icons';
import {
  Alert,
  Button,
  Form,
  Input,
  Modal,
  Space,
  Typography,
  Upload,
  theme,
} from 'antd';
import type { UploadProps } from 'antd';
import { appealsApi } from '@/features/appeals/api';
import { toast } from '@/store/toastStore';

const { Text } = Typography;
const { Dragger } = Upload;

interface SubmitAppealModalProps {
  open: boolean;
  registrationId: string;
  eventTitle: string;
  onClose: () => void;
  onSuccess: () => void | Promise<void>;
}

interface AppealFormValues {
  reason: string;
}

const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export function SubmitAppealModal({
  open,
  registrationId,
  eventTitle,
  onClose,
  onSuccess,
}: SubmitAppealModalProps) {
  const { token } = theme.useToken();
  const [form] = Form.useForm<AppealFormValues>();

  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      form.resetFields();
      setEvidenceUrl('');
      setUploadedFileName('');
    }
  }, [open, form]);

  const uploadProps: UploadProps = {
    name: 'file',
    multiple: false,
    maxCount: 1,
    showUploadList: false,
    accept: '.jpg,.jpeg,.png,.webp,.pdf',
    disabled: uploading || submitting,
    customRequest: async ({ file, onSuccess: onUploadSuccess, onError }) => {
      const rawFile = file as File;
      if (rawFile.size > MAX_SIZE_BYTES) {
        toast.error('Dung lượng tệp minh chứng tối đa 5MB.');
        onError?.(new Error('File quá lớn'));
        return;
      }

      setUploading(true);
      try {
        const res = await appealsApi.uploadEvidence(rawFile);
        setEvidenceUrl(res.evidenceUrl);
        setUploadedFileName(rawFile.name);
        toast.success('Đã tải tệp minh chứng lên thành công.');
        onUploadSuccess?.(res);
      } catch (err) {
        const errorObj = err instanceof Error ? err : new Error('Tải tệp minh chứng thất bại.');
        toast.error(errorObj.message);
        onError?.(errorObj);
      } finally {
        setUploading(false);
      }
    },
  };

  async function handleFinish(values: AppealFormValues) {
    const trimmed = values.reason.trim();
    if (!evidenceUrl) {
      toast.error('Vui lòng tải lên ảnh hoặc PDF minh chứng hợp lệ.');
      return;
    }

    setSubmitting(true);
    try {
      await appealsApi.submitAppeal(registrationId, {
        reason: trimmed,
        evidenceUrl,
      });
      toast.success('Đã gửi đơn giải trình xin vắng có phép. Vui lòng chờ Ban tổ chức xét duyệt.');
      await onSuccess();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Không thể gửi đơn giải trình.');
    } finally {
      setSubmitting(false);
    }
  }

  const isPdf = evidenceUrl.toLowerCase().endsWith('.pdf');

  return (
    <Modal
      open={open}
      onCancel={() => {
        if (!submitting && !uploading) onClose();
      }}
      centered
      width={540}
      destroyOnClose
      maskClosable={!submitting && !uploading}
      footer={null}
      title={
        <div className="leading-tight">
          <h2 className="m-0 text-base font-bold">Gửi minh chứng xin vắng có phép</h2>
          <Text type="secondary" style={{ fontSize: 12, fontWeight: 400 }}>
            Sự kiện: {eventTitle}
          </Text>
        </div>
      }
    >
      <div className="space-y-4 pt-2">
        <Alert
          type="warning"
          showIcon
          message="Quy định giải trình vắng mặt"
          description="Mỗi lượt bị đánh dấu Vắng mặt chỉ được gửi 01 đơn giải trình trong vòng 72 giờ. Nếu được chấp thuận, điểm uy tín bị trừ sẽ được hoàn lại đầy đủ và trạng thái chuyển sang Vắng có phép."
        />

        <Form<AppealFormValues>
          form={form}
          layout="vertical"
          requiredMark={false}
          onFinish={(values) => void handleFinish(values)}
        >
          <Form.Item
            name="reason"
            label="Lý do vắng mặt / thiếu điểm danh ra (tối thiểu 15 ký tự)"
            rules={[
              { required: true, message: 'Vui lòng trình bày lý do giải trình.' },
              {
                validator: (_, value: string | undefined) => {
                  if (!value || value.trim().length >= 15) {
                    return Promise.resolve();
                  }
                  return Promise.reject(new Error('Lý do giải trình phải có ít nhất 15 ký tự.'));
                },
              },
            ]}
          >
            <Input.TextArea
              rows={4}
              maxLength={2000}
              showCount
              disabled={submitting}
              placeholder="Trình bày rõ nguyên nhân bất khả kháng (ví dụ: lịch thi trùng, giấy khám bệnh, sự cố y tế...)"
            />
          </Form.Item>

          <Form.Item
            label="Tệp minh chứng (Ảnh JPG/PNG/WEBP hoặc PDF, tối đa 5MB)"
            required
          >
            <Dragger {...uploadProps}>
              <p className="ant-upload-drag-icon" style={{ marginBottom: 8 }}>
                <InboxOutlined style={{ color: token.colorPrimary }} />
              </p>
              <p className="ant-upload-text" style={{ fontSize: 13.5, marginBottom: 4 }}>
                {uploading
                  ? 'Đang tải tệp minh chứng lên...'
                  : evidenceUrl
                    ? 'Nhấn hoặc kéo thả để thay đổi tệp minh chứng'
                    : 'Nhấn hoặc kéo thả ảnh chụp giấy xác nhận / tệp PDF vào đây'}
              </p>
              <p className="ant-upload-hint" style={{ fontSize: 12 }}>
                Hỗ trợ định dạng: .jpg, .jpeg, .png, .webp, .pdf (dung lượng tối đa 5MB)
              </p>
            </Dragger>

            {evidenceUrl ? (
              <div
                className="mt-3 rounded-lg p-3"
                style={{
                  background: token.colorBgLayout,
                  border: `1px solid ${token.colorBorderSecondary}`,
                }}
              >
                <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                  <Space size={6}>
                    <PaperClipOutlined aria-hidden="true" style={{ color: token.colorSuccess }} />
                    <Text strong style={{ color: token.colorSuccess, fontSize: 12.5 }}>
                      {uploadedFileName || 'Đã đính kèm minh chứng'}
                    </Text>
                  </Space>
                  <a
                    href={evidenceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold"
                  >
                    Xem tệp
                  </a>
                </div>

                {isPdf ? (
                  <div
                    className="flex items-center gap-2 rounded p-2.5 text-xs"
                    style={{ background: token.colorBgContainer }}
                  >
                    <FileTextOutlined
                      aria-hidden="true"
                      style={{ fontSize: 18, color: token.colorError }}
                    />
                    <Text style={{ fontSize: 12.5 }}>
                      Tệp PDF minh chứng đã sẵn sàng gửi xét duyệt.
                    </Text>
                  </div>
                ) : (
                  <img
                    src={evidenceUrl}
                    alt="Xem trước minh chứng"
                    className="max-h-48 w-full rounded object-contain"
                    style={{ background: token.colorBgContainer }}
                  />
                )}
              </div>
            ) : null}
          </Form.Item>

          <div className="flex justify-end gap-2 pt-2">
            <Button onClick={onClose} disabled={submitting || uploading}>
              Hủy
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={submitting}
              disabled={uploading || !evidenceUrl}
              icon={<SendOutlined aria-hidden="true" />}
            >
              Gửi đơn giải trình
            </Button>
          </div>
        </Form>
      </div>
    </Modal>
  );
}
