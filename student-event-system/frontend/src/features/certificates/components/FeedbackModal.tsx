import { useEffect, useState } from 'react';
import { SafetyCertificateOutlined } from '@ant-design/icons';
import {
  Alert,
  Button,
  Checkbox,
  Form,
  Input,
  Modal,
  Radio,
  Rate,
  Space,
  Typography,
} from 'antd';
import { certificatesApi } from '@/features/certificates/api';
import { toast } from '@/store/toastStore';

const { Text } = Typography;

interface FeedbackModalProps {
  open: boolean;
  eventId: string;
  eventTitle: string;
  onClose: () => void;
  onSuccess: () => Promise<void> | void;
}

interface FeedbackFormValues {
  rating: number;
  organizationQuality: string;
  wouldRecommend: boolean;
  isAnonymous: boolean;
  comment?: string;
}

const RATING_DESCRIPTIONS = [
  'Rất chưa hài lòng',
  'Chưa hài lòng',
  'Bình thường',
  'Hài lòng',
  'Rất hài lòng',
];

const QUALITY_OPTIONS = ['Rất tốt', 'Tốt', 'Bình thường', 'Cần cải thiện'];

export function FeedbackModal({
  open,
  eventId,
  eventTitle,
  onClose,
  onSuccess,
}: FeedbackModalProps) {
  const [form] = Form.useForm<FeedbackFormValues>();
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      form.setFieldsValue({
        rating: 5,
        organizationQuality: 'Rất tốt',
        wouldRecommend: true,
        isAnonymous: false,
        comment: '',
      });
    }
  }, [open, form]);

  async function handleFinish(values: FeedbackFormValues) {
    setSubmitting(true);
    try {
      const res = await certificatesApi.submitFeedback(eventId, {
        rating: values.rating || 5,
        comment: values.comment?.trim() || undefined,
        surveyAnswers: {
          organizationQuality: values.organizationQuality,
          wouldRecommend: values.wouldRecommend,
        },
        isAnonymous: values.isAnonymous,
      });
      toast.success(`Đã mở khóa chứng nhận điện tử! Mã xác thực: ${res.verificationCode}`);
      await onSuccess();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gửi đánh giá thất bại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      centered
      width={500}
      destroyOnClose
      footer={null}
      title={
        <h2 className="m-0 text-base font-bold">Đánh giá &amp; Nhận Chứng nhận</h2>
      }
    >
      <div className="space-y-4 pt-2">
        <Text type="secondary" style={{ display: 'block', fontSize: 13 }}>
          Sự kiện: <Text strong>{eventTitle}</Text>
        </Text>

        <Form<FeedbackFormValues>
          form={form}
          layout="vertical"
          requiredMark={false}
          initialValues={{
            rating: 5,
            organizationQuality: 'Rất tốt',
            wouldRecommend: true,
            isAnonymous: false,
            comment: '',
          }}
          onFinish={(values) => void handleFinish(values)}
        >
          <Form.Item
            name="rating"
            label="Mức độ hài lòng chung (1–5 sao)"
            rules={[{ required: true, message: 'Vui lòng chọn số sao đánh giá.' }]}
          >
            <Rate tooltips={RATING_DESCRIPTIONS} />
          </Form.Item>

          <Form.Item name="organizationQuality" label="Đánh giá công tác tổ chức">
            <Radio.Group optionType="button" buttonStyle="solid">
              {QUALITY_OPTIONS.map((opt) => (
                <Radio.Button key={opt} value={opt}>
                  {opt}
                </Radio.Button>
              ))}
            </Radio.Group>
          </Form.Item>

          <Form.Item name="wouldRecommend" valuePropName="checked" style={{ marginBottom: 10 }}>
            <Checkbox>Tôi sẵn sàng giới thiệu các sự kiện tiếp theo cho bạn bè</Checkbox>
          </Form.Item>

          <Form.Item name="isAnonymous" valuePropName="checked" style={{ marginBottom: 14 }}>
            <Checkbox>
              <span>
                <strong>Đánh giá ẩn danh</strong> — BTC không thấy tên và MSSV trong báo cáo khảo
                sát (chứng nhận PDF vẫn cấp đầy đủ họ tên của bạn).
              </span>
            </Checkbox>
          </Form.Item>

          <Form.Item name="comment" label="Nhận xét góp ý cho Ban tổ chức">
            <Input.TextArea
              rows={3}
              maxLength={1000}
              showCount
              placeholder="Nội dung bổ ích, diễn giả truyền đạt rõ ràng..."
            />
          </Form.Item>

          <Alert
            type="info"
            showIcon
            icon={<SafetyCertificateOutlined aria-hidden="true" />}
            message="Chứng nhận PDF có mã QR xác thực sẽ tự động mở khóa ngay sau khi gửi khảo sát."
            style={{ marginBottom: 16 }}
          />

          <div className="flex justify-end gap-2">
            <Button onClick={onClose} disabled={submitting}>
              Đóng
            </Button>
            <Button type="primary" htmlType="submit" loading={submitting}>
              <Space size={6}>
                <span>Gửi đánh giá &amp; Mở khóa PDF</span>
              </Space>
            </Button>
          </div>
        </Form>
      </div>
    </Modal>
  );
}
