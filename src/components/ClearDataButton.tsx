import { Button, Modal } from 'antd';
import { useGlobalContext } from 'context/GlobalContext';

export function ClearDataButton({ disabled = false }: { disabled?: boolean }) {
  const { busy, clearData } = useGlobalContext();
  function confirmClear() {
    Modal.confirm({
      title: '清除本地数据？',
      content: '将删除此浏览器保存的抽卡记录并返回首页。原始文件不受影响，之后需要重新导入。',
      okText: '确认清除',
      okType: 'danger',
      cancelText: '取消',
      onOk: clearData,
    });
  }
  return (
    <Button danger type='text' disabled={busy || disabled} onClick={confirmClear}>
      清除本地数据
    </Button>
  );
}
