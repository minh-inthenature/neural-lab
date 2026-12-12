import type { StarterTemplate } from '../types/python';

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'tpl-numpy-matmul',
    title: 'NumPy Matrix Operations',
    description: 'Matrix multiplication, shapes, transposes, and feature normalization.',
    category: 'Linear Algebra',
    code: `import numpy as np

X = np.array([
    [1.0, 2.0, 3.0],
    [4.0, 5.0, 6.0],
])
W = np.array([
    [0.2, -0.1],
    [0.5, 0.3],
    [-0.4, 0.8],
])

Y = X @ W
mean = Y.mean(axis=0, keepdims=True)
std = Y.std(axis=0, keepdims=True) + 1e-6
Y_norm = (Y - mean) / std

print("X shape:", X.shape, "W shape:", W.shape)
print("Y = X @ W:\\n", np.round(Y, 4))
print("Normalized Y:\\n", np.round(Y_norm, 4))
`,
  },
  {
    id: 'tpl-linear-regression',
    title: 'Linear Regression (NumPy)',
    description: 'Fit y = w*x + b via vectorized MSE gradients.',
    category: 'Machine Learning',
    code: `import numpy as np

x = np.array([1.0, 2.0, 3.0, 4.0])
y = np.array([3.0, 5.0, 7.0, 9.0])  # true: 2x + 1

w, b = 0.0, 0.0
lr = 0.05

for epoch in range(1, 101):
    y_hat = w * x + b
    err = y_hat - y
    loss = np.mean(err ** 2)
    dw = 2.0 * np.mean(err * x)
    db = 2.0 * np.mean(err)
    w -= lr * dw
    b -= lr * db
    if epoch in (1, 20, 50, 100):
        print(f"epoch={epoch:3d} | w={w:.3f} | b={b:.3f} | mse={loss:.5f}")
`,
  },
  {
    id: 'tpl-perceptron',
    title: 'Perceptron Training Loop',
    description: 'Train a binary perceptron on the linearly separable AND gate.',
    category: 'Neural Networks',
    code: `X = [[0, 0], [0, 1], [1, 0], [1, 1]]
y = [0, 0, 0, 1]
w = [0.0, 0.0]
b = 0.0
lr = 0.1

for epoch in range(8):
    errors = 0
    for xi, yi in zip(X, y):
        z = xi[0] * w[0] + xi[1] * w[1] + b
        pred = 1 if z >= 0 else 0
        err = yi - pred
        if err != 0:
            w[0] += lr * err * xi[0]
            w[1] += lr * err * xi[1]
            b += lr * err
            errors += 1
    if errors == 0:
        print(f"Converged at epoch {epoch + 1}: w={w}, b={round(b, 2)}")
        break
`,
  },
  {
    id: 'tpl-mlp',
    title: '2-Layer MLP Forward & Backward',
    description: 'Tiny XOR MLP forward pass and backprop step in NumPy.',
    category: 'Neural Networks',
    code: `import numpy as np

np.random.seed(42)
X = np.array([[0, 0], [0, 1], [1, 0], [1, 1]], dtype=float)
y = np.array([[0], [1], [1], [0]], dtype=float)

W1 = np.random.randn(2, 4) * 0.8
b1 = np.zeros((1, 4))
W2 = np.random.randn(4, 1) * 0.8
b2 = np.zeros((1, 1))

def sigmoid(z):
    return 1.0 / (1.0 + np.exp(-z))

lr = 0.5
for step in range(1, 801):
    h = np.tanh(X @ W1 + b1)
    out = sigmoid(h @ W2 + b2)
    loss = np.mean((out - y) ** 2)

    d_out = 2.0 * (out - y) / len(X) * out * (1.0 - out)
    dW2 = h.T @ d_out
    db2 = np.sum(d_out, axis=0, keepdims=True)
    dh = (d_out @ W2.T) * (1.0 - h ** 2)
    dW1 = X.T @ dh
    db1 = np.sum(dh, axis=0, keepdims=True)

    W2 -= lr * dW2; b2 -= lr * db2
    W1 -= lr * dW1; b1 -= lr * db1

print("Final loss:", round(float(loss), 5))
print("Predictions:", np.round(out.ravel(), 3))
`,
  },
  {
    id: 'tpl-activations',
    title: 'Activation Functions Suite',
    description: 'Compare ReLU, Sigmoid, Tanh, and Softmax on sample logits.',
    category: 'Neural Networks',
    code: `import numpy as np

z = np.array([-2.0, -0.5, 0.0, 1.2, 3.0])

relu = np.maximum(0, z)
sigmoid = 1.0 / (1.0 + np.exp(-z))
tanh = np.tanh(z)
shifted = z - np.max(z)
softmax = np.exp(shifted) / np.sum(np.exp(shifted))

print("z:      ", z)
print("ReLU:   ", relu)
print("Sigmoid:", np.round(sigmoid, 4))
print("Tanh:   ", np.round(tanh, 4))
print("Softmax:", np.round(softmax, 4), "sum=", round(float(np.sum(softmax)), 4))
`,
  },
  {
    id: 'tpl-grad-descent',
    title: '1D Gradient Descent',
    description: 'Minimize f(w) = (w - 3)^2 + 1 using analytical gradients.',
    category: 'Optimization',
    code: `w = -4.0
lr = 0.2

for step in range(1, 16):
    loss = (w - 3.0) ** 2 + 1.0
    grad = 2.0 * (w - 3.0)
    w = w - lr * grad
    if step in (1, 2, 5, 10, 15):
        print(f"Step {step:2d} | w = {w:7.4f} | loss = {loss:7.4f}")
`,
  },
  {
    id: 'tpl-conv2d',
    title: 'Basic CNN Conv2D + MaxPool',
    description: 'Slide a 3x3 vertical edge filter and apply 2x2 max pooling.',
    category: 'Computer Vision',
    code: `import numpy as np

image = np.array([
    [10, 10, 10, 80, 80, 80],
    [10, 10, 10, 80, 80, 80],
    [10, 10, 10, 80, 80, 80],
    [10, 10, 10, 80, 80, 80],
    [10, 10, 10, 80, 80, 80],
    [10, 10, 10, 80, 80, 80],
], dtype=float)

kernel = np.array([[-1, 0, 1], [-2, 0, 2], [-1, 0, 1]], dtype=float)
out_h, out_w = image.shape[0] - 2, image.shape[1] - 2
feat = np.zeros((out_h, out_w))
for i in range(out_h):
    for j in range(out_w):
        feat[i, j] = np.maximum(0, np.sum(image[i:i+3, j:j+3] * kernel))

pooled = feat.reshape(2, 2, 2, 2).max(axis=(1, 3))
print("ReLU Feature Map (4x4):\\n", feat)
print("2x2 MaxPool (2x2):\\n", pooled)
`,
  },
  {
    id: 'tpl-pytorch-dataloader',
    title: 'PyTorch Dataset & DataLoader (Ref)',
    description: 'Reference PyTorch pattern (inspect or ask AI Tutor; PyTorch is not in browser WASM).',
    category: 'PyTorch',
    code: `# Reference PyTorch Dataset & DataLoader pattern
# Note: Browser Pyodide runs Python + NumPy locally (not full PyTorch).
# Use "Ask AI" -> Code Review to inspect or adapt PyTorch code!

pytorch_snippet = """
import torch
from torch.utils.data import Dataset, DataLoader

class TensorPairDataset(Dataset):
    def __init__(self, X, y):
        self.X = torch.tensor(X, dtype=torch.float32)
        self.y = torch.tensor(y, dtype=torch.long)

    def __len__(self):
        return len(self.X)

    def __getitem__(self, idx):
        return self.X[idx], self.y[idx]

loader = DataLoader(TensorPairDataset([[1, 2], [3, 4], [5, 6]], [0, 1, 0]), batch_size=2, shuffle=True)
"""
print("PyTorch reference snippet ready. Tap 'Ask AI' -> Code Review to walk through Dataset/DataLoader!")
`,
  },
];
