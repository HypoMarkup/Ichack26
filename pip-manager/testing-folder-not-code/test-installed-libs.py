
import numpy as np
import matplotlib.pyplot as plt

# Create two vectors
v1 = np.array([1, 2])
v2 = np.array([2, 1])

# Vector addition
v_sum = v1 + v2
print(f"v1 + v2 = {v_sum}")

# Dot product
dot = np.dot(v1, v2)
print(f"Dot product: {dot}")

# Plot the vectors
plt.figure()
plt.quiver(0, 0, v1[0], v1[1], angles='xy', scale_units='xy', scale=1, color='r', label='v1')
plt.quiver(0, 0, v2[0], v2[1], angles='xy', scale_units='xy', scale=1, color='b', label='v2')
plt.quiver(0, 0, v_sum[0], v_sum[1], angles='xy', scale_units='xy', scale=1, color='g', label='v1+v2')
plt.xlim(-1, 4)
plt.ylim(-1, 4)
plt.grid()
plt.legend()
plt.title('Vector Addition with Numpy and Matplotlib')
plt.show()
